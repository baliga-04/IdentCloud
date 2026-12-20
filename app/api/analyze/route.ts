import { analyze } from "../../../lib/inference";
import { photoPixels, PhotoError } from "../../../lib/photo";
import { analyzeRoboflow } from "../../../lib/roboflow";

export const runtime = "nodejs";

const noStore = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const error = (status: number, message: string, retry?: number) => Response.json(
  { error: message },
  { status, headers: retry ? { ...noStore, "Retry-After": String(retry) } : noStore },
);

// A process-wide budget also bounds anonymous traffic when no proxy can vouch for IP headers.
let windowEnd = 0, attempts = 0, active = 0;

function sameSite(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;
  const url = new URL(request.url);
  const host = request.headers.get("host")?.toLowerCase() ?? url.host;
  const origin = request.headers.get("origin");
  const expected = new URL(process.env.APP_ORIGIN || url.protocol + "//" + host);
  return host === expected.host && (origin === null || origin === expected.origin);
}

export async function POST(request: Request) {
  try {
    if (!sameSite(request)) return error(403, "Asal permintaan tidak diizinkan.");
  } catch {
    return error(403, "Asal permintaan tidak valid.");
  }
  const provider = request.headers.get("x-identcloud-provider") ?? "local";
  const remote = provider === "roboflow";
  const strict = request.headers.get("x-identcloud-mode") === "strict";
  if (!remote && provider !== "local") return error(400, "Penyedia analisis tidak dikenal.");
  if (remote && (!process.env.ROBOFLOW_API_KEY?.trim() || !request.headers.has("origin"))) {
    return error(403, "Analisis Roboflow tidak tersedia. Gunakan pilihan lokal.");
  }
  const now = Date.now();
  if (now >= windowEnd) {
    attempts = 0;
    windowEnd = now + 60_000;
  }
  if (++attempts > 60) return error(429, "Batas analisis tercapai. Tunggu satu menit.", Math.ceil((windowEnd - now) / 1000));
  if (active >= 2) return error(429, "Server sedang sibuk. Coba lagi dalam beberapa detik.", 3);
  active++;
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(15_000)]);
  const timeout = () => error(504, "Analisis terlalu lama. Coba lagi dengan foto lebih kecil.");
  const work = photoPixels(request, signal, remote ? 640 : 224)
    .then(pixels => remote ? analyzeRoboflow(pixels, signal) : analyze(pixels, signal, strict))
    .then(result => Response.json(result, { headers: noStore }))
    .catch(reason => {
      if (signal.aborted) return timeout();
      if (reason instanceof PhotoError) return error(reason.status, reason.message);
      return remote ? error(502, "Roboflow tidak dapat memproses foto. Coba pilihan lokal.")
        : error(503, "Model lokal belum siap. Coba lagi nanti.");
    })
    // Even if the browser disconnects, account for native work until it actually finishes.
    .finally(() => { active--; });
  return Promise.race([work, new Promise<Response>(resolve => {
    if (signal.aborted) resolve(timeout());
    else signal.addEventListener("abort", () => resolve(timeout()), { once: true });
  })]);
}
