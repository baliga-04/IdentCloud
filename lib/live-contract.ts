// All times crossing this boundary are milliseconds since the Unix epoch.
export const MAX_CAPTURE_AGE_MS = 15 * 60_000;
export const MAX_FIX_AGE_MS = 60_000;
export const MAX_ACCURACY_M = 1_000;
export const WEATHER_TIMEOUT_MS = 6_000;
export const MAX_FORECAST_OFFSET_MS = 35 * 60_000;
export const MAX_GRID_DISTANCE_KM = 30;

export type LiveFix = { latitude: number; longitude: number; accuracy: number; timestamp: number };
export type LiveCapture = { fix: LiveFix; capturedAt: number };
export type LiveVisual = {
  name?: string;
  alternatives: string[];
  confidence: "kuat" | "terbatas" | "tidak cukup";
  features: string[];
  message: string;
};
export type WeatherData = {
  validAt: number;
  fetchedAt: number;
  receivedAt: number;
  source: string;
  url: string;
  resolutionKm: number;
  distanceKm: number;
  total: number;
  low: number;
  mid: number;
  high: number;
  precipitation: number;
  isDay: boolean;
  warnings: string[];
};
export type CrossCheck = {
  status: "Mendukung" | "Bertentangan" | "Belum dapat memvalidasi";
  explanation: string;
};
export type LiveResult = {
  visual: LiveVisual;
  weather?: WeatherData;
  check: CrossCheck;
  unavailable?: string;
};

export function locationIssue(fix: LiveFix, capturedAt: number): string | null {
  if (!Number.isFinite(fix.latitude) || Math.abs(fix.latitude) > 90 ||
      !Number.isFinite(fix.longitude) || Math.abs(fix.longitude) > 180) {
    return "Koordinat tidak valid. Coba baca lokasi kembali.";
  }
  if (!Number.isFinite(fix.accuracy) || fix.accuracy <= 0 || fix.accuracy > MAX_ACCURACY_M) {
    return "Akurasi lokasi belum memadai. Coba di tempat terbuka dan perbarui lokasi.";
  }
  if (!Number.isSafeInteger(fix.timestamp) || !Number.isSafeInteger(capturedAt) ||
      Math.abs(capturedAt - fix.timestamp) > MAX_FIX_AGE_MS) {
    return "Waktu lokasi dan foto terpaut lebih dari satu menit. Perbarui lokasi atau ambil foto baru.";
  }
  return null;
}

// Only this reduced copy may cross the network. Do not serialize the original fix.
export function weatherRequest({ fix, capturedAt }: LiveCapture): LiveCapture {
  return {
    capturedAt,
    fix: {
      latitude: Math.round(fix.latitude * 10) / 10,
      longitude: Math.round(fix.longitude * 10) / 10,
      timestamp: Math.round(fix.timestamp),
      accuracy: Math.ceil(fix.accuracy),
    },
  };
}
