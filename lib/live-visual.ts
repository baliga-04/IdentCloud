import { readBrowserFrame, runBrowserModel } from "./browser";
import { catalog } from "./catalog";
import { area, checkScene, classifyFeatures, interpret, poolTokens, type Head } from "./classifier";
import type { LiveVisual } from "./live-contract";
import { minSide, type Region } from "./regions";

type Frame = { features: string[]; issue?: string };
type Sample = { position: string; name: string };
type Progress = (message: string) => void;

// Lower 2.5th percentile of cosine similarity to head.center in the training
// split. Recompute with scripts/train.py if the model or training set changes.
const MIN_SIMILARITY = 0.8749736711970637;

export function resemblesTrainingSky(vector: Float32Array, head: Head) {
  const dot = vector.reduce((sum, value, i) => sum + value * head.center[i], 0);
  const norm = Math.hypot(...vector) * Math.hypot(...head.center);
  return norm > 0 && dot / norm >= MIN_SIMILARITY;
}

// Describe measurements separately from the genus traits suggested for inspection.
export function inspectFrame(pixels: Uint8Array): Frame {
  if (pixels.length !== area * 3) throw Error("Ukuran bingkai tidak sesuai.");
  let dark = 0, clipped = 0, blue = 0, neutral = 0, top = 0, bottom = 0;
  for (let i = 0; i < area; i++) {
    const r = pixels[3*i], g = pixels[3*i+1], b = pixels[3*i+2];
    const light = 0.299*r + 0.587*g + 0.114*b;
    if (light < 45) dark++;
    if (light > 250) clipped++;
    if (light >= 45 && b > r + 18 && b >= g) blue++;
    else if (light >= 45 && Math.max(r, g, b) - Math.min(r, g, b) < 30) neutral++;
    if (i < area / 2) top += light;
    else bottom += light;
  }
  if (dark > area / 3) return { features: [], issue: "Foto terlalu gelap atau langit terhalang. Cari pandangan yang lebih terang dan terbuka." };
  if (clipped > area / 3) return { features: [], issue: "Bagian yang terlalu terang menutupi detail. Ubah arah kamera untuk menghindari silau." };
  const rejected = checkScene(pixels, true);
  if (rejected) return { features: [], issue: rejected.message };

  const features: string[] = [];
  if (neutral > area / 2) features.push("Warna putih dan kelabu mendominasi foto.");
  else if (blue > area / 5 && neutral > area / 5) features.push("Tampak bidang biru serta bagian putih atau kelabu.");
  else if (blue > area / 2) features.push("Warna biru mendominasi foto.");

  const difference = (top - bottom) / (area / 2);
  if (Math.abs(difference) >= 20) features.push(difference > 0
    ? "Bagian atas foto lebih terang daripada bagian bawah."
    : "Bagian bawah foto lebih terang daripada bagian atas.");
  else features.push("Kecerahan rata-rata bagian atas dan bawah hampir sama.");
  return { features };
}

function withheld(message: string): LiveVisual {
  return { alternatives: [], features: [], confidence: "tidak cukup", message };
}

export function describePrediction(scores: number[], features: string[], samples: Sample[]): LiveVisual {
  const full = interpret(scores);
  if (full.status === "contrail" || full.status === "clear") return withheld(full.message);
  const mixed = samples.length === 2 && samples[0].name !== samples[1].name;
  const alternatives = new Set(mixed ? samples.map(s => s.name) : []);
  for (const name of full.alternatives) alternatives.add(name);
  if (full.name) alternatives.delete(full.name);
  const comparison = catalog.find(c => c.name === (full.name ?? full.alternatives[0]));
  const observations = [...features];
  if (comparison) observations.push(`Bandingkan dengan ciri ${comparison.name}. ${comparison.description}`);
  if (mixed) observations.push(`Dugaan per area berbeda. ${samples[0].name} di ${samples[0].position} dan ${samples[1].name} di ${samples[1].position} mungkin tampak bersamaan.`);
  const strong = full.name && !mixed && interpret(scores, true).status === "identified";
  return {
    name: full.name,
    alternatives: Array.from(alternatives).slice(0, 2),
    features: observations,
    confidence: strong ? "kuat" : full.name ? "terbatas" : "tidak cukup",
    message: !full.name ? "Pola pada foto belum cukup untuk memilih satu genus."
      : mixed ? "Pola antarbagian berbeda. Dugaan utama berasal dari foto utuh."
      : strong ? "Satu pola paling menonjol dalam perbandingan model."
      : "Model mengutamakan satu pola, tetapi petunjuknya masih terbatas.",
  };
}

async function classify(data: Float32Array, signal: AbortSignal, progress: Progress) {
  const { tokens, head } = await runBrowserModel(data, signal, progress);
  const vector = poolTokens(tokens);
  if (!resemblesTrainingSky(vector, head)) return;
  return classifyFeatures(vector, head);
}

// Two non-overlapping halves, never more than three model calls per capture.
function splitFrame(width: number, height: number): Array<Region & {position: string}> {
  if (Math.max(width, height) < minSide * 2) return [];
  if (width >= height) {
    const half = Math.floor(width / 2);
    return [
      { x: 0, y: 0, width: half, height, position: "kiri" },
      { x: half, y: 0, width: width - half, height, position: "kanan" },
    ];
  }
  const half = Math.floor(height / 2);
  return [
    { x: 0, y: 0, width, height: half, position: "atas" },
    { x: 0, y: half, width, height: height - half, position: "bawah" },
  ];
}

export async function inspectLivePhoto(image: HTMLImageElement, signal: AbortSignal, progress: Progress): Promise<LiveVisual> {
  signal.throwIfAborted();
  const { naturalWidth: width, naturalHeight: height } = image;
  if (Math.min(width, height) < minSide || Math.max(width, height) > 8192 || width * height > 25_000_000) {
    return withheld("Ukuran foto kamera tidak sesuai. Ambil ulang foto.");
  }
  const { pixels, data } = readBrowserFrame(image);
  const frame = inspectFrame(pixels);
  if (frame.issue) return withheld(frame.issue);
  const scores = await classify(data, signal, progress);
  if (!scores) return withheld("Pola foto terlalu berbeda dari contoh langit yang dikenal. Penuhi bingkai dengan langit, jauh dari bangunan dan pohon.");

  const samples: Sample[] = [];
  if (interpret(scores).status !== "contrail") {
    for (const region of splitFrame(width, height)) {
      signal.throwIfAborted();
      const crop = readBrowserFrame(image, region);
      if (inspectFrame(crop.pixels).issue) break;
      const local = await classify(crop.data, signal, () => progress("Membandingkan dua bagian langit…"));
      const name = local && interpret(local, true).name;
      if (!name) break;
      samples.push({ position: region.position, name });
    }
  }
  return describePrediction(scores, frame.features, samples);
}
