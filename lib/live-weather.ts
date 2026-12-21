import {
  locationIssue, MAX_CAPTURE_AGE_MS, MAX_FIX_AGE_MS, MAX_FORECAST_OFFSET_MS,
  MAX_GRID_DISTANCE_KM, WEATHER_TIMEOUT_MS, type LiveCapture, type WeatherData,
} from "./live-contract";

const MINUTE = 60_000;
const CACHE_TTL = 5 * MINUTE;
const fields = ["cloud_cover", "cloud_cover_low", "cloud_cover_mid", "cloud_cover_high", "precipitation", "is_day"];
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
};
function error(status: number, code: string) {
  return Response.json({ error: code }, {
    status, headers: status === 429 ? { ...headers, "Retry-After": "60" } : headers,
  });
}

class TooLarge extends Error {}

// Bound both streams independently of optional Content-Length and compressed wire sizes.
async function readJSON(message: Request | Response, limit: number, signal: AbortSignal): Promise<unknown> {
  const length = message.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > limit)) throw new TooLarge();
  if (!message.body || signal.aborted) throw Error();
  const reader = message.body.getReader();
  const cancel = () => { void reader.cancel().catch(() => {}); };
  const bytes = new Uint8Array(limit);
  let offset = 0;
  signal.addEventListener("abort", cancel, { once: true });
  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.byteLength > limit) {
        cancel();
        throw new TooLarge();
      }
      bytes.set(value, offset);
      offset += value.byteLength;
    }
    if (signal.aborted) throw Error();
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, offset)));
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

function record(data: unknown): data is Record<string, unknown> {
  return typeof data === "object" && !!data && !Array.isArray(data);
}

function validCapture(data: unknown, now: number): data is LiveCapture {
  if (!record(data) || !record(data.fix) || Object.keys(data).length !== 2 ||
      Object.keys(data.fix).length !== 4) return false;
  const { fix, capturedAt } = data as LiveCapture;
  return !locationIssue(fix, capturedAt) && Number.isInteger(fix.accuracy) &&
    Number.isInteger(fix.latitude * 10) && Number.isInteger(fix.longitude * 10) &&
    now - capturedAt <= MAX_CAPTURE_AGE_MS && Math.max(capturedAt, fix.timestamp) <= now + MAX_FIX_AGE_MS;
}

function distanceKm(lat: number, lon: number, capture: LiveCapture) {
  const rad = Math.PI / 180;
  const { latitude, longitude } = capture.fix;
  const a = Math.sin((latitude - lat) * rad / 2) ** 2 +
    Math.cos(lat * rad) * Math.cos(latitude * rad) * Math.sin((longitude - lon) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}

// The cache retains only the validated forecast for the rounded cell and hour.
type Forecast = Omit<WeatherData, "receivedAt" | "warnings">;
function forecast(data: unknown, capture: LiveCapture, fetchedAt: number): Forecast | null {
  if (!record(data) || !record(data.hourly) || !record(data.hourly_units) || data.utc_offset_seconds !== 0) return null;
  const { hourly, hourly_units: units, latitude, longitude } = data;
  if (typeof latitude !== "number" || !(Math.abs(latitude) <= 90) ||
      typeof longitude !== "number" || !(Math.abs(longitude) <= 180)) return null;
  const distance = distanceKm(latitude, longitude, capture);
  if (distance > MAX_GRID_DISTANCE_KM) return null;

  const times = hourly.time;
  if (units.time !== "unixtime" || !Array.isArray(times) || !times.length ||
      !times.every((t, i) => Number.isSafeInteger(t) && t % 3600 === 0 && (!i || t === times[i - 1] + 3600))) return null;
  let index = 0;
  const offset = (i: number) => Math.abs(times[i] * 1000 - capture.capturedAt);
  for (let i = 1; i < times.length; i++) if (offset(i) < offset(index)) index = i;
  if (offset(index) > MAX_FORECAST_OFFSET_MS) return null;
  const values = fields.map((field, i) => {
    const series = hourly[field];
    const unit = i < 4 ? "%" : i === 4 ? "mm" : "";
    return Array.isArray(series) && series.length === times.length && units[field] === unit ? series[index] : null;
  });
  const [total, low, mid, high, precipitation, day] = values;
  if (!values.every(Number.isFinite) || values.slice(0, 4).some(v => v < 0 || v > 100) ||
      precipitation < 0 || (day !== 0 && day !== 1)) return null;
  return {
    validAt: times[index] * 1000, fetchedAt, source: "Prakiraan NOAA GFS global via Open-Meteo",
    url: "https://open-meteo.com/en/docs/gfs-api", resolutionKm: 13,
    distanceKm: Math.round(distance * 10) / 10, total, low, mid, high, precipitation, isDay: day === 1,
  };
}

function weatherURL({ fix }: LiveCapture) {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: String(fix.latitude), longitude: String(fix.longitude),
    models: "gfs_global", hourly: fields.join(","), past_hours: "2", forecast_hours: "3",
    timeformat: "unixtime", cell_selection: "nearest",
  }).toString();
  return url;
}

function describe(data: Forecast, capture: LiveCapture, receivedAt: number): WeatherData {
  const warnings = ["Grid prakiraan mencakup wilayah luas. Awan di sekitar Anda bisa berbeda."];
  if (capture.fix.accuracy > 250) warnings.push("Akurasi lokasi terbatas. Jarak grid dihitung dari lokasi yang dibulatkan.");
  if (data.distanceKm > data.resolutionKm) warnings.push("Pusat grid cukup jauh dari lokasi yang dibulatkan.");
  if (Math.abs(data.validAt - capture.capturedAt) >= 20 * MINUTE) warnings.push("Selisih waktu mencapai 20 menit atau lebih. Awan bisa berpindah.");
  if (data.validAt > capture.capturedAt) warnings.push("Jam berlaku prakiraan sesudah waktu foto.");
  return { ...data, receivedAt, warnings };
}

function sameOrigin(request: Request, expectedOrigin: string) {
  try {
    const origin = new URL(expectedOrigin);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
    const site = request.headers.get("sec-fetch-site");
    return (origin.protocol === "https:" || (origin.protocol === "http:" && local)) &&
      request.headers.get("origin") === origin.origin && (!site || site === "same-origin") &&
      (request.headers.get("host") ?? new URL(request.url).host).toLowerCase() === origin.host;
  } catch {
    return false;
  }
}

export function createWeatherHandler(timeoutMs = WEATHER_TIMEOUT_MS) {
  const cache = new Map<string, Forecast>();
  let minuteEnd = 0, dayEnd = 0, attempts = 0, calls = 0, active = 0;
  return async function handleWeather(request: Request, expectedOrigin: string): Promise<Response> {
    const receivedAt = Date.now();
    if (request.method !== "POST") return error(405, "method");
    if (!sameOrigin(request, expectedOrigin)) return error(403, "origin");
    if (new URL(request.url).search) return error(400, "query");
    if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(request.headers.get("content-type") ?? "") ||
        request.headers.has("content-encoding")) return error(415, "format");
    if (receivedAt >= minuteEnd) { attempts = 0; minuteEnd = receivedAt + MINUTE; }
    if (receivedAt >= dayEnd) { calls = 0; dayEnd = receivedAt + 1440 * MINUTE; }
    if (++attempts > 60 || active >= 6) return error(429, "busy");

    active++;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    const timer = setTimeout(cancel, timeoutMs);
    const { signal } = controller;
    request.signal.addEventListener("abort", cancel, { once: true });
    try {
      if (request.signal.aborted) return error(408, "cancelled");
      let input: unknown;
      try {
        input = await readJSON(request, 512, signal);
      } catch (cause) {
        if (signal.aborted) return error(408, "timeout");
        return cause instanceof TooLarge ? error(413, "size") : error(400, "json");
      }
      if (!validCapture(input, receivedAt)) return error(422, "capture");
      const hour = Math.ceil(input.capturedAt / 3_600_000 - 0.5);
      const key = [input.fix.latitude, input.fix.longitude, hour].join("/");
      for (const [id, entry] of cache) if (receivedAt - entry.fetchedAt >= CACHE_TTL) cache.delete(id);
      let data = cache.get(key);
      if (!data) {
        if (++calls > 5000) return error(429, "quota");
        const response = await fetch(weatherURL(input), { signal, cache: "no-store", redirect: "error" });
        if (!response.ok || !/^application\/json\b/i.test(response.headers.get("content-type") ?? "")) {
          void response.body?.cancel().catch(() => {});
          return error(502, "provider");
        }
        const json = await readJSON(response, 16_384, signal);
        const parsed = forecast(json, input, Date.now());
        if (!parsed) return error(422, "forecast");
        data = parsed;
        if (data.validAt === hour * 3_600_000) {
          if (cache.size >= 128) cache.delete(cache.keys().next().value!);
          cache.set(key, data);
        }
      }
      return Response.json(describe(data, input, receivedAt), { headers });
    } catch {
      return signal.aborted ? error(504, "timeout") : error(502, "provider");
    } finally {
      clearTimeout(timer);
      request.signal.removeEventListener("abort", cancel);
      active--;
    }
  };
}

export const handleWeather = createWeatherHandler();
