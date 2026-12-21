import type { Analysis } from "./contract";
export const SIDE = 224;
export const labels = [
  "Altocumulus", "Altostratus", "Cirrocumulus", "Cirrostratus", "Cirrus", "Clear Sky",
  "Contrail", "Cumulonimbus", "Cumulus", "Nimbostratus", "Stratocumulus", "Stratus",
];
export const area = SIDE * SIDE;
export type Head = { labels: string[]; center: number[]; weight: number[][]; bias: number[] };
// The classifier only knows ten genera and contrails. Scene checks are heuristics.
export function checkScene(pixels: Uint8Array, requireDetail = false): Analysis | undefined {
  let light = 0, square = 0, blue = 0, sky = 0, warm = 0, sharpness = 0;
  const luma = new Float32Array(area);
  for (let i = 0; i < area; i++) {
    const r = pixels[i * 3], g = pixels[i * 3 + 1], b = pixels[i * 3 + 2];
    const v = 0.299 * r + 0.587 * g + 0.114 * b;
    luma[i] = v;
    light += v;
    square += v * v;
    const isBlue = b > r + 18 && g > r - 6 && b >= g - 6 && g >= b * 0.4;
    if (isBlue) blue++;
    if (r > 105 && r > g && g > b + 12 && g > r * 0.45) warm++;
    if (v > 45 && (isBlue || Math.max(r, g, b) - Math.min(r, g, b) < 42)) sky++;
    if (i > 2 * SIDE && i % SIDE > 0 && i % SIDE < SIDE - 1) {
      const j = i - SIDE;
      const edge = 4 * luma[j] - luma[j - 1] - luma[j + 1] - luma[j - SIDE] - v;
      sharpness += edge * edge;
    }
  }
  const mean = light / area, variance = square / area - mean ** 2;
  if (mean < 30 || mean > 248 || (sky + warm) / area < 0.4 || sharpness / area > 1700) {
    return { mode: "local", status: "not_sky", alternatives: [],
      message: "Langit sulit dikenali. Arahkan kamera ke langit yang cukup terang dan kurangi objek di depan." };
  }
  if (blue / area > 0.989 && sharpness / area < 4 && variance < 650) {
    return { mode: "local", status: "clear", alternatives: [],
      message: "Bidang biru mendominasi foto. Belum terlihat bentuk awan yang jelas." };
  }
  if (variance < 4 || ((requireDetail || blue / area < 0.92) && (variance < 16 || sharpness / area < 1.5))) {
    return { mode: "local", status: "blurry", alternatives: [],
      message: "Detail awan kurang jelas. Periksa fokus kamera atau pilih foto dengan kontras lebih baik." };
  }
}

export function interpret(scores: number[], strict = false): Analysis {
  if (scores.length !== labels.length || scores.some(n => !Number.isFinite(n) || n < 0 || n > 1)
    || Math.abs(scores.reduce((sum, n) => sum + n, 0) - 1) > 0.001) {
    throw new Error("Invalid model output");
  }
  const ranked = scores.map((score, index) => ({ score, name: labels[index] }))
    .sort((a, b) => b.score - a.score);
  const first = ranked[0];
  // Softmax values are not calibrated probabilities. Use them only for ranking and abstention.
  const uncertain = first.score < (strict ? 0.8 : 0.45) || first.score - ranked[1].score < 0.15;
  const alternatives = ranked.slice(uncertain ? 0 : 1)
    .filter(({ name, score }) => name !== "Clear Sky" && name !== "Contrail" && score >= 0.05)
    .slice(0, 2).map(entry => entry.name);
  if (uncertain) return { status: "uncertain", mode: "local", alternatives,
    message: strict ? "Belum cukup bukti untuk satu jawaban dalam mode ketat. Bandingkan kandidat di bawah atau ambil foto lain."
      : "Belum ada jenis awan yang cukup menonjol. Jika ada beberapa bentuk, potret satu kelompok awan saja." };
  if (first.name === "Clear Sky") return { status: "clear", mode: "local", alternatives,
    message: "Langit tampak cerah. Belum terlihat bentuk awan yang cukup menonjol." };
  if (first.name === "Contrail") return { status: "contrail", mode: "local", alternatives,
    message: "Garis putih ini kemungkinan jejak kondensasi pesawat yang terbentuk dari kristal es." };
  return { status: "identified", mode: "local", name: first.name, alternatives,
    message: first.score < 0.8 ? "Ini kandidat awal. Bandingkan cirinya dengan foto sebelum menyimpulkan genus."
      : "Pola foto paling mendukung genus ini. Cocokkan cirinya dengan awan yang Anda lihat." };
}

// Arithmetic matches the Float32 feature extraction used by scripts/embed.mjs.
export function classifyTokens(tokens: Float32Array, head: Head) {
  return classifyFeatures(poolTokens(tokens), head);
}

export function poolTokens(tokens: Float32Array) {
  if (tokens.length !== 196 * 768) throw new Error("Unexpected token dimensions");
  const vector = new Float32Array(768);
  for (let i = 0; i < tokens.length; i++) vector[i % 768] += tokens[i] / 196;
  return vector;
}

export function classifyFeatures(vector: Float32Array, head: Head) {
  const centered = head.center.map((value, j) => vector[j] - value);
  const scale = Math.hypot(...centered) || 1;
  const logits = head.weight.map((row, k) =>
    head.bias[k] + row.reduce((sum, weight, j) => sum + weight * centered[j], 0) / scale);
  const max = Math.max(...logits);
  const exp = logits.map(v => Math.exp(v - max));
  const total = exp.reduce((a, b) => a + b, 0);
  return labels.map(name => name === "Clear Sky" ? 0 : exp[head.labels.indexOf(name)] / total);
}
