import sharp from "sharp";

export const MAX_BYTES = 8 * 1024 * 1024;
export const SIDE = 224;
const PIXEL_LIMIT = 25_000_000;
const MAX_SIDE = 8192;
const supported = ["image/jpeg", "image/png", "image/webp"];

export class PhotoError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

const overSize = () => new PhotoError(413, "Ukuran berkas melebihi 8 MiB.");
const wrongFormat = () => new PhotoError(415, "Gunakan foto JPEG, PNG, atau WebP biasa.");
const invalid = () => new PhotoError(422, "Foto rusak atau tidak terbaca. Coba simpan ulang foto.");
const overscale = () => new PhotoError(413, "Perkecil foto hingga 25 megapiksel dan maksimal 8192 piksel per sisi.");

// Enforce the limit even for HTTP streams without Content-Length.
async function readPhoto(request: Request, signal: AbortSignal) {
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_BYTES)) throw overSize();
  if (!request.body) throw invalid();
  const reader = request.body.getReader();
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener("abort", cancel, { once: true });
  let total = 0;
  const bytes = Buffer.allocUnsafe(length === null ? MAX_BYTES : Number(length));
  try {
    while (true) {
      signal.throwIfAborted();
      const { value, done } = await reader.read();
      if (done) break;
      if (value.byteLength + total > bytes.length) {
        cancel();
        throw overSize();
      }
      bytes.set(value, total);
      total += value.byteLength;
    }
    signal.throwIfAborted();
    if (!total || (length !== null && total !== bytes.length)) throw invalid();
    return bytes.subarray(0, total);
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

function detectFormat(buf: Buffer) {
  if (buf.length < 12) throw wrongFormat();
  if (buf.readUIntBE(0, 3) === 0xffd8ff) return "jpeg";
  if (buf.readUInt32BE(0) === 0x89504e47 && buf.readUInt32BE(4) === 0x0d0a1a0a) {
    // A valid APNG declares its animation before IDAT. Some decoders return only the first frame.
    for (let p = 8; p + 12 <= buf.length; p += 12 + buf.readUInt32BE(p)) {
      const chunk = buf.toString("latin1", p + 4, p + 8);
      if (chunk === "acTL") throw wrongFormat();
      if (chunk === "IDAT") break;
    }
    return "png";
  }
  if (buf.toString("latin1", 0, 4) === "RIFF" && buf.toString("latin1", 8, 12) === "WEBP") {
    return "webp";
  }
  throw wrongFormat();
}

export async function photoPixels(request: Request, signal: AbortSignal, size: 224 | 640 = SIDE) {
  const mime = request.headers.get("content-type")?.trim().toLowerCase() ?? "";
  if (!supported.includes(mime) || request.headers.has("content-encoding")) throw wrongFormat();
  const buf = await readPhoto(request, signal);
  const format = detectFormat(buf);
  if (mime !== "image/" + format) throw wrongFormat();
  try {
    const pipeline = sharp(buf, { failOn: "warning", limitInputPixels: PIXEL_LIMIT, ignoreIcc: true });
    const { width, height, pages, format: decoded } = await pipeline.metadata();
    if (format !== decoded || (pages ?? 1) !== 1) throw wrongFormat();
    if (Math.max(width, height) > MAX_SIDE || width * height > PIXEL_LIMIT) throw overscale();
    if (Math.min(width, height) < 96) throw new PhotoError(422, "Pilih foto minimal 96 piksel per sisi.");
    signal.throwIfAborted();
    // Raw RGB only, never pass EXIF, embedded text, profiles, or the original file to the classifier.
    const pixels = await pipeline.autoOrient().flatten({ background: "#ffffff" })
      .toColourspace("srgb").resize(size, size, { fit: "fill", kernel: "cubic" })
      .timeout({ seconds: 5 }).raw().toBuffer();
    if (pixels.length !== size * size * 3) throw invalid();
    return pixels;
  } catch (error) {
    if (error instanceof PhotoError) throw error;
    if (error instanceof Error && error.message.includes("pixel limit")) throw overscale();
    throw invalid();
  }
}
