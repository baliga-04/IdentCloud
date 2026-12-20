import { catalog } from "./catalog";
import type { Analysis } from "./contract";

export type Coordinates = { lat: number; lon: number };
export type Layer = "cloud" | "rain" | "wind";

export type Observation = {
  id: string;
  at: string;
  location?: Coordinates;
  notes: string;
  thumbnail?: string;
  area?: string;
  analysis: Analysis;
  correction: string[];
};

export const statusText: Record<Analysis["status"], string> = {
  identified: "Perkiraan genus",
  clear: "Langit cerah",
  contrail: "Kemungkinan jejak kondensasi",
  not_sky: "Langit tidak terlihat jelas",
  blurry: "Foto kurang tajam",
  uncertain: "Hasil belum meyakinkan",
};

export const maxEntries = 100;
export const maxNotes = 1500;
const maxChars = 2_400_000;
const key = "identcloud.journal.v1";
const jpegPrefix = "data:image/jpeg;base64,";
const genera = new Set(catalog.map(cloud => cloud.name));
type StoragePort = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type Journal = { entries: Observation[]; raw: string | null };

export function localTime(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export function captureTime(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || localTime(date) !== value) {
    throw new Error("Periksa tanggal dan waktu pengambilan foto.");
  }
  return date.toISOString();
}

function validLocation({ lat, lon }: Coordinates) {
  return Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lon) && Math.abs(lon) <= 180;
}

export function coordinates(latitude: string, longitude: string): Coordinates | undefined {
  if (!latitude.trim() && !longitude.trim()) return;
  const decimal = (v: string) => /^[+-]?(?:\d+([.,]\d+)?|[.,]\d+)$/.test(v.trim())
    ? Number(v.trim().replace(",", ".")) : NaN;
  const location = { lat: decimal(latitude), lon: decimal(longitude) };
  if (!validLocation(location)) {
    throw new Error("Isi lintang dari −90 sampai 90 dan bujur dari −180 sampai 180, atau kosongkan keduanya.");
  }
  return location;
}

export function mapLink(location: Coordinates, at: string, layer: Layer) {
  if (!validLocation(location)) throw new Error("Koordinat tidak valid.");
  const decimal = (value: number) => String(Number(value.toFixed(6)));
  const params = new URLSearchParams({
    lat: decimal(location.lat), lon: decimal(location.lon), at: new Date(at).toISOString(), layer,
  });
  return "https://baliga-04.github.io/website/#" + params;
}

function validNames(names: unknown): names is string[] {
  return Array.isArray(names) && names.every(name => genera.has(name));
}

function validEntry(entry: Observation) {
  const result = entry?.analysis;
  return typeof entry?.id === "string" && !!entry.id
    && typeof entry.at === "string" && Number.isFinite(Date.parse(entry.at))
    && typeof entry.notes === "string" && entry.notes.length <= maxNotes
    && (entry.location === undefined || (entry.location && validLocation(entry.location)))
    && (entry.area === undefined || typeof entry.area === "string")
    && (entry.thumbnail === undefined || (typeof entry.thumbnail === "string"
      && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(entry.thumbnail)
      && (entry.thumbnail.length - jpegPrefix.length) % 4 === 0))
    && validNames(entry.correction) && !!result && Object.hasOwn(statusText, result.status)
    && ["local", "roboflow", "demo"].includes(result.mode)
    && (result.name === undefined || genera.has(result.name))
    && validNames(result.alternatives) && typeof result.message === "string";
}

function validEntries(entries: unknown): entries is Observation[] {
  return Array.isArray(entries) && entries.every(validEntry)
    && new Set(entries.map(entry => entry.id)).size === entries.length;
}

export function readJournal(store: StoragePort = window.localStorage): Journal {
  const raw = store.getItem(key);
  if (raw === null) return { raw, entries: [] };
  const entries: unknown = JSON.parse(raw);
  if (!validEntries(entries)) throw new Error("Jurnal tidak dapat dibaca.");
  return { raw, entries };
}

export function writeJournal(previous: Journal, entries: Observation[], store: StoragePort = window.localStorage): Journal {
  // A tab may have edited or deleted this journal while the form was open.
  if (store.getItem(key) !== previous.raw) {
    throw new Error("Jurnal berubah di tab lain. Tutup dan buka kembali jurnal sebelum mengubahnya.");
  }
  if (!validEntries(entries)) throw new Error("Data pengamatan tidak valid.");
  const raw = entries.length ? JSON.stringify(entries) : null;
  if (entries.length > maxEntries || (raw && raw.length > maxChars)) {
    throw new Error("Jurnal penuh. Hapus pengamatan lama atau coba simpan tanpa foto.");
  }
  try {
    if (raw === null) store.removeItem(key);
    else store.setItem(key, raw);
  } catch {
    throw new Error("Perubahan belum tersimpan. Periksa izin dan ruang penyimpanan peramban.");
  }
  return { raw, entries };
}

export function hasCorrection(entry: Observation) {
  return entry.correction.length > 0 && entry.analysis.mode !== "demo";
}

export function correctionExport(entries: Observation[], approvedPhotos: ReadonlySet<string> = new Set()) {
  // Use an allowlist so new journal fields stay private by default.
  const corrections = entries.filter(hasCorrection)
    .map(({ id, analysis, correction, thumbnail }) => ({
      analysis: {
        mode: analysis.mode, status: analysis.status,
        ...(analysis.name && { name: analysis.name }), alternatives: analysis.alternatives,
      },
      correction,
      ...(approvedPhotos.has(id) && thumbnail && { thumbnail }),
    }));
  return { format: "identcloud.corrections.v1", corrections };
}

export function personalExport(entries: Observation[]) {
  return { format: "identcloud.journal.v1", entries };
}

export function makeThumbnail(image: HTMLImageElement) {
  if (!image.naturalWidth || !image.naturalHeight) throw new Error("Foto belum siap.");
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

export function thumbnailFile(data: string) {
  const pixels = Uint8Array.from(atob(data.slice(jpegPrefix.length)), c => c.charCodeAt(0));
  return new File([pixels], "pengamatan.jpg", { type: "image/jpeg" });
}
