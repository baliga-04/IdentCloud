import sharp from "sharp";
import { catalog } from "./catalog";
import type { Analysis } from "./contract";

const endpoint = "https://serverless.roboflow.com/cloud-classification-mf91q-9e2lz/1";
const labels = new Map(catalog.map(({ name }) => [name.toLowerCase(), name]));
const maxResponseBytes = 256 * 1024;
const side = 640;

async function readDetections(response: Response): Promise<unknown> {
  if (!response.ok || !response.body || !/^application\/json(?:;|$)/i.test(response.headers.get("content-type") ?? "")) {
    await response.body?.cancel();
    throw new Error();
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxResponseBytes) {
        await reader.cancel();
        throw new Error();
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } finally {
    reader.releaseLock();
  }
}

function interpretDetections(data: unknown): Analysis {
  if (!data || typeof data !== "object" || !("predictions" in data) || !Array.isArray(data.predictions)) {
    throw new Error();
  }
  // RF-DETR can return several boxes for the same genus. Scores do not sum to one.
  const best = new Map<string, number>();
  for (const detection of data.predictions) {
    const name = typeof detection?.class === "string" && labels.get(detection.class.toLowerCase());
    const score = detection?.confidence;
    if (!name || !Number.isFinite(score) || score < 0 || score > 1) throw new Error();
    best.set(name, Math.max(best.get(name) ?? 0, score));
  }
  const ranked = [...best].filter(([, score]) => score >= 0.4).sort((a, b) => b[1] - a[1]);
  const [first, second] = ranked;
  if (!first || first[1] < 0.55 || (second && first[1] - second[1] < 0.1)) {
    return {
      mode: "roboflow", status: "uncertain", alternatives: ranked.slice(0, 2).map(([name]) => name),
      message: "Belum ada satu jenis awan yang menonjol. Coba potret satu kelompok awan dengan fokus lebih jelas.",
    };
  }
  return {
    mode: "roboflow", status: "identified", name: first[0], alternatives: ranked.slice(1, 3).map(([name]) => name),
    message: "Ini perkiraan dari deteksi Roboflow terkuat. Satu foto dapat memuat beberapa jenis awan.",
  };
}

/** Server only. The API route must obtain consent for this individual upload before calling. */
export async function analyzeRoboflow(pixels: Buffer, signal: AbortSignal): Promise<Analysis> {
  const key = process.env.ROBOFLOW_API_KEY?.trim();
  if (!key || pixels.length !== side * side * 3) throw new Error("Roboflow tidak tersedia.");
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(10_000)]);
  try {
    deadline.throwIfAborted();
    const jpeg = await sharp(pixels, { raw: { width: side, height: side, channels: 3 } })
      .jpeg({ quality: 92 }).toBuffer();
    deadline.throwIfAborted();
    const response = await fetch(endpoint, {
      method: "POST", redirect: "error", cache: "no-store", credentials: "omit",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: jpeg.toString("base64"), signal: deadline,
    });
    const data = await readDetections(response);
    deadline.throwIfAborted();
    return interpretDetections(data);
  } catch {
    // Never include the URL, response body, credentials or original exception in logs or API errors.
    throw new Error("Analisis Roboflow gagal.");
  }
}
