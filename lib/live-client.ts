import {
  locationIssue, weatherRequest, WEATHER_TIMEOUT_MS, MAX_CAPTURE_AGE_MS, MAX_FORECAST_OFFSET_MS,
  MAX_GRID_DISTANCE_KM, type LiveCapture, type LiveResult, type LiveVisual, type WeatherData,
} from "./live-contract";
import { aimWarning, type Aim } from "./live-direction";
import { crossCheck } from "./live-reasoning";

const unknown = "Belum dapat memvalidasi";
const fallback = "Pemeriksaan data meteorologi tidak tersedia; hasil ini berdasarkan foto.";
type Progress = (message: string) => void;

function unavailable(visual: LiveVisual, reason: string): LiveResult {
  return { visual, check: {status: unknown, explanation: reason}, unavailable: fallback + " " + reason };
}

function validForecast(data: WeatherData, capturedAt: number) {
  return data && data.url === "https://open-meteo.com/en/docs/gfs-api" &&
    typeof data.source === "string" && data.source.length > 0 &&
    [data.validAt, data.fetchedAt, data.receivedAt].every(Number.isSafeInteger) &&
    Math.abs(data.validAt - capturedAt) <= MAX_FORECAST_OFFSET_MS &&
    Math.abs(data.receivedAt - capturedAt) <= MAX_CAPTURE_AGE_MS &&
    Math.abs(data.receivedAt - data.fetchedAt) <= MAX_CAPTURE_AGE_MS &&
    Number.isFinite(data.distanceKm) && data.distanceKm >= 0 && data.distanceKm <= MAX_GRID_DISTANCE_KM &&
    Number.isFinite(data.resolutionKm) && data.resolutionKm > 0 &&
    [data.low, data.mid, data.high, data.total].every(value => Number.isFinite(value) && value >= 0 && value <= 100) &&
    Number.isFinite(data.precipitation) && data.precipitation >= 0 && typeof data.isDay === "boolean" &&
    Array.isArray(data.warnings) && data.warnings.every(item => typeof item === "string");
}

export async function analyzeLive(
  image: HTMLImageElement, capture: LiveCapture, signal: AbortSignal, progress: Progress,
  previous?: LiveVisual, aim: Aim = "unknown",
): Promise<LiveResult> {
  signal.throwIfAborted();
  if (Math.min(image.naturalWidth, image.naturalHeight) < 224 ||
      Math.max(image.naturalWidth, image.naturalHeight) > 1920) throw Error("Ukuran gambar kamera tidak sesuai.");
  // Keep the original visual decision on weather retry. No visual output in progress callbacks.
  const visual = previous ?? await (await import("./live-visual")).inspectLivePhoto(image,
    AbortSignal.any([signal, AbortSignal.timeout(180_000)]), progress);
  signal.throwIfAborted();
  if (!visual.name && !visual.alternatives.length) {
    return { visual, check: { status: unknown, explanation: visual.message } };
  }
  const issue = locationIssue(capture.fix, capture.capturedAt);
  if (issue) return unavailable(visual, issue);
  if (Date.now() - capture.capturedAt > MAX_CAPTURE_AGE_MS) return unavailable(visual, "Ambil foto baru.");

  progress("Mengambil data cuaca terbaru di sekitar lokasi…");
  const deadline = AbortSignal.timeout(WEATHER_TIMEOUT_MS + 2_000);
  let weather: WeatherData;
  try {
    const response = await fetch("/api/live-weather", {
      method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify(weatherRequest(capture)), cache: "no-store", credentials: "omit",
      redirect: "error", signal: AbortSignal.any([signal, deadline]),
    });
    if (response.status === 429) return unavailable(visual, "Batas permintaan tercapai. Tunggu sebentar.");
    if (response.status === 504) return unavailable(visual, "Waktu tunggu penyedia habis.");
    if (response.status === 422) return unavailable(visual, "Waktu atau lokasi data tidak cocok dengan foto.");
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) throw Error();
    weather = await response.json();
    if (!validForecast(weather, capture.capturedAt)) {
      return unavailable(visual, "Prakiraan tidak lengkap atau terlalu jauh dari waktu atau lokasi foto.");
    }
  } catch {
    signal.throwIfAborted();
    return unavailable(visual, deadline.aborted ? "Batas tunggu 8 detik terlewati." : "Periksa koneksi dan coba lagi.");
  }
  signal.throwIfAborted();
  progress("Memeriksa kesesuaian hasil…");
  const warning = aimWarning(aim);
  const check = warning ? { status: unknown, explanation: warning } as const : crossCheck(visual, weather);
  return { visual, weather, check };
}
