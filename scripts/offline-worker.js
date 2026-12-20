// Downloads only happen in the page, after the visitor explicitly opts in.
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

async function saved(path) {
  const pointer = await caches.match("/offline.json", { cacheName: "identcloud-offline-index" });
  if (!pointer) return;
  const { name, urls } = await pointer.json();
  if (name.startsWith("identcloud-offline-pack-") && urls.includes(path)) {
    return caches.match(path, { cacheName: name });
  }
}

async function serve(request, path) {
  // Vite, the runtime and model chunks have immutable URLs. Check the network
  // first for HTML, the classifier head and pictures, which can change in place.
  const immutable = /^\/(assets\/|ort\/|models\/[a-f0-9]+\/)/.test(path);
  if (immutable) {
    const hit = await saved(path).catch(() => undefined);
    if (hit) return hit;
  }
  try {
    const response = await fetch(request);
    if (immutable || response.status < 500) return response;
    return await saved(path) || response;
  } catch (error) {
    const hit = await saved(path);
    if (hit) return hit;
    throw error;
  }
}

self.addEventListener("fetch", event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin ||
      request.cache === "no-store" || request.headers.has("range") || request.headers.has("authorization")) return;
  const home = request.mode === "navigate" && (url.pathname === "/" || url.pathname === "/index.html");
  if (!home && (url.search || !/^\/(assets\/|clouds\/|models\/|ort\/|hero\.webp$|icon\.svg$|[\w.-]+\.txt$)/.test(url.pathname))) return;
  event.respondWith(serve(request, home ? "/" : url.pathname));
});
