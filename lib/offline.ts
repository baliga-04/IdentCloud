const INDEX = "identcloud-offline-index";
const PACK = "identcloud-offline-pack-";
const MANIFEST = "/offline.json";

type Asset = { url: string; size: number; hash: string };
type Release = { version: string; bytes: number };
type Saved = Release & { name: string; urls: string[] };
type Package = Release & { shell: string; files: Asset[]; headers: Headers };
export type OfflineState = {
  saved?: Saved;
  available?: Package;
  ready: boolean;
  hasCache: boolean;
};

export function isOfflineAsset(url: string) {
  return /^\/(?:assets\/[\w.-]+\.(?:css|m?js|woff2?)|clouds\/(?:(?:thumbs|practice)\/)?[a-z]+\.webp|models\/(?:head\.json|[a-f0-9]{12}\/\d+\.bin)|ort\/[\d.]+\/[\w.-]+\.(?:wasm|mjs)|hero\.webp|icon\.svg|(?:credits|apache-2\.0|[\w-]+-license)\.txt)$/.test(url);
}

function supportsOffline() {
  return window.isSecureContext && "serviceWorker" in navigator && "caches" in window &&
    "locks" in navigator && !!crypto.subtle;
}

const requestOptions = { cache: "no-store", credentials: "omit", redirect: "error" } as const;

async function latest(signal: AbortSignal): Promise<Package> {
  const response = await fetch(MANIFEST, { ...requestOptions, signal });
  if (!response.ok) throw Error();
  const release: Package = await response.json();
  if (!/^[a-f0-9]{64}$/.test(release.version) || !release.files.length ||
      !release.files.every(file => isOfflineAsset(file.url) && /^[a-f0-9]{64}$/.test(file.hash) &&
        Number.isSafeInteger(file.size) && file.size > 0 && file.size <= 25 * 1024 * 1024)) throw Error();
  const headers = new Headers({ "Content-Type": "text/html; charset=utf-8" });
  for (const key of ["Content-Security-Policy", "Permissions-Policy", "X-Content-Type-Options", "Referrer-Policy"]) {
    const value = response.headers.get(key);
    if (value) headers.set(key, value);
  }
  return { ...release, headers };
}

export async function inspectOffline(signal: AbortSignal, known?: Package): Promise<OfflineState> {
  if (!supportsOffline()) throw Error();
  const [available, pointer, names, registration] = await Promise.all([
    known ?? latest(AbortSignal.any([signal, AbortSignal.timeout(12000)])).catch(() => undefined),
    caches.match(MANIFEST, { cacheName: INDEX }),
    caches.keys(),
    navigator.serviceWorker.getRegistration("/"),
  ]);
  const saved: Saved | undefined = await pointer?.json();
  const hasCache = names.some(name => name.startsWith(PACK));
  let ready = false;
  if (saved && names.includes(saved.name) && registration?.active?.scriptURL === location.origin + "/sw.js") {
    const keys = await (await caches.open(saved.name)).keys();
    const urls = new Set(keys.map(request => new URL(request.url).pathname));
    ready = saved.urls.every(url => urls.has(url));
  }
  return { saved, available, ready, hasCache };
}

// Serialize preparation and deletion across all tabs, including after a reload.
function exclusive(operation: () => Promise<void>) {
  return navigator.locks.request(INDEX, { ifAvailable: true }, lock => {
    if (!lock) throw new DOMException("Busy", "InvalidStateError");
    return operation();
  });
}

async function discardPackages(except?: string) {
  for (const name of await caches.keys()) {
    if (name.startsWith(PACK) && name !== except) await caches.delete(name);
  }
}

export function removeOffline() {
  return exclusive(async () => {
    await caches.delete(INDEX);
    await discardPackages();
  });
}

async function storeAsset(cache: Cache, file: Asset, signal: AbortSignal, progress: (n: number) => void) {
  const response = await fetch(file.url, { ...requestOptions, signal });
  if (!response.ok || !response.body) throw Error();
  const reader = response.body.getReader();
  const bytes = new Uint8Array(file.size);
  let offset = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes.set(value, offset);
    offset += value.length;
    progress(offset);
  }
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const hash = Array.from(digest, n => n.toString(16).padStart(2, "0")).join("");
  if (offset !== file.size || hash !== file.hash) throw Error();
  signal.throwIfAborted();
  const headers = new Headers({ "Content-Type": response.headers.get("content-type") || "application/octet-stream" });
  await cache.put(file.url, new Response(bytes, { headers }));
}

export function prepareOffline(pack: Package, signal: AbortSignal, progress: (n: number) => void) {
  return exclusive(async () => {
    const pointer = await caches.match(MANIFEST, { cacheName: INDEX });
    const previous: Saved | undefined = await pointer?.json();
    await discardPackages(previous?.name);
    signal.throwIfAborted();
    const name = PACK + pack.version + "-" + crypto.randomUUID();
    const cache = await caches.open(name);
    try {
      await cache.put("/", new Response(pack.shell, { headers: pack.headers }));
      let completed = new TextEncoder().encode(pack.shell).length;
      for (const file of pack.files) {
        signal.throwIfAborted();
        await storeAsset(cache, file, signal, bytes => progress(completed + bytes));
        completed += file.size;
      }
      signal.throwIfAborted();
      // serviceWorker.ready can remain pending if installation is blocked.
      const stop = AbortSignal.any([signal, AbortSignal.timeout(30_000)]);
      await Promise.race([
        navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })
          .then(() => navigator.serviceWorker.ready),
        new Promise<never>((_, reject) => stop.addEventListener("abort", () => reject(stop.reason), { once: true })),
      ]);
      const index = await caches.open(INDEX);
      const saved: Saved = {
        name, version: pack.version, bytes: pack.bytes, urls: ["/", ...pack.files.map(file => file.url)],
      };
      // Only switch the active pointer after the entire release has been verified.
      signal.throwIfAborted();
      await index.put(MANIFEST, Response.json(saved));
    } catch (error) {
      await caches.delete(name);
      throw error;
    }
    await discardPackages(name).catch(() => {}); // A later retry can remove leftover data.
  });
}
