import { catalog } from "./catalog";
import type { Analysis } from "./contract";

// Use source pixels throughout. CSS scales only the overlay, never the crop coordinates.
export type Size = { width: number; height: number };
export type Region = Size & { x: number; y: number };
export const minSide = 96;

export function fitRegion(size: Size, region: Region): Region {
  const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n)));
  const width = clamp(region.width, minSide, size.width);
  const height = clamp(region.height, minSide, size.height);
  return {
    width, height,
    x: clamp(region.x, 0, size.width - width),
    y: clamp(region.y, 0, size.height - height),
  };
}

export function centerRegion({ width, height }: Size) {
  return fitRegion({ width, height }, { x: width / 5, y: height / 5, width: width * .6, height: height * .6 });
}

// Keep the initial areas distinct and reasonably square, even on panoramas.
// This is a sampling grid. It makes no assumptions about cloud boundaries.
export function suggestRegions({ width, height }: Size): Region[] {
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  if (long < minSide * 2) return [];
  const splitBoth = short >= minSide * 2 && long < short * 2;
  const count = Math.min(4, Math.floor(long / minSide), Math.max(2, Math.round(long / short)));
  const cols = splitBoth ? 2 : width >= height ? count : 1;
  const rows = splitBoth ? 2 : height > width ? count : 1;
  return Array.from({ length: cols * rows }, (_, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    const x = Math.round(col * width / cols), y = Math.round(row * height / rows);
    return {
      x, y,
      width: Math.round((col + 1) * width / cols) - x,
      height: Math.round((row + 1) * height / rows) - y,
    };
  });
}

export function regionLabel(size: Size, region: Region, index: number) {
  const x = (region.x + region.width / 2) / size.width;
  const y = (region.y + region.height / 2) / size.height;
  const side = x < 1 / 3 ? "kiri" : x > 2 / 3 ? "kanan" : "";
  const level = y < 1 / 3 ? "atas" : y > 2 / 3 ? "bawah" : "";
  return `Area ${index + 1} · ${[side, level].filter(Boolean).join(" ") || "tengah"}`;
}

export function identifiedGenera(results: Analysis[]) {
  const names = new Set<string>();
  for (const { status, mode, name } of results) {
    if (mode !== "demo" && status === "identified" && name && catalog.some(c => c.name === name)) {
      names.add(name);
    }
  }
  return Array.from(names);
}

export async function cropRegion(image: HTMLImageElement, region: Region, index: number) {
  const { x, y, width, height } = region;
  const canvas = document.createElement("canvas");
  // Bound memory and PNG size while keeping even a narrow strip valid for the server.
  const scale = Math.min(1, Math.max(1024 / Math.max(width, height), minSide / Math.min(width, height)));
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = "high";
  context.drawImage(image, x, y, width, height, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Canvas encoding failed");
  return new File([blob], `area-${index + 1}.png`, { type: blob.type });
}
