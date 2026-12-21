import { area, SIDE, checkScene, classifyTokens, interpret, type Head } from "./classifier";
import type { Region } from "./regions";

type Progress = (message: string) => void;
const hash = "0dd31785a2713f1113ef2272472165c69d580473dae38d7b47568ac587795e70";

async function loadModel(signal: AbortSignal, progress: Progress) {
  const base = location.origin + "/ort/1.31.1/";
  const moduleUrl = base + "ort.wasm.min.mjs";
  const ort: typeof import("onnxruntime-web") = await import(/* webpackIgnore: true */ /* @vite-ignore */ moduleUrl);
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = base;
  const response = await fetch("/models/head.json", {signal});
  if (!response.ok) throw Error("Missing classifier");
  const head: Head = await response.json();
  const bytes = new Uint8Array(94553333);
  const chunk = 20 * 1024 * 1024;
  for (let i = 0; i * chunk < bytes.length; ++i) {
    progress("Memuat model " + (i + 1) + " dari 5…");
    const res = await fetch("/models/" + hash.slice(0, 12) + "/" + i + ".bin", {signal});
    if (!res.ok) throw Error("Missing model");
    bytes.set(new Uint8Array(await res.arrayBuffer()), i * chunk);
  }
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  if (Array.from(digest, n => n.toString(16).padStart(2, "0")).join("") !== hash) throw Error("Invalid model");
  signal.throwIfAborted();
  progress("Menyiapkan model…");
  const model = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
  return {ort, model, head};
}

let session: ReturnType<typeof loadModel> | undefined;

export async function analyzeBrowser(image: HTMLImageElement, strict: boolean, signal: AbortSignal, progress: Progress) {
  signal.throwIfAborted();
  const {pixels, data} = readBrowserFrame(image);
  const rejected = checkScene(pixels);
  if (rejected) return rejected;
  const {tokens, head} = await runBrowserModel(data, signal, progress);
  return interpret(classifyTokens(tokens, head), strict);
}

export function readBrowserFrame(image: HTMLImageElement, crop?: Region) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIDE;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, SIDE, SIDE);
  ctx.imageSmoothingQuality = "high";
  if (crop) ctx.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, SIDE, SIDE);
  else ctx.drawImage(image, 0, 0, SIDE, SIDE);
  const rgba = ctx.getImageData(0, 0, SIDE, SIDE).data;
  const pixels = new Uint8Array(area * 3);
  const data = new Float32Array(area * 3);
  for (let i = 0; i < area; ++i) {
    for (let j = 0; j < 3; ++j) {
      const channel = rgba[4*i+j];
      pixels[3*i+j] = channel;
      data[i+j*area] = channel / 127.5 - 1;
    }
  }
  return { pixels, data };
}

export async function runBrowserModel(data: Float32Array, signal: AbortSignal, progress: Progress) {
  session ??= loadModel(signal, progress).catch(error => {
    session = undefined;
    throw error;
  });
  const {ort, model, head} = await session;
  signal.throwIfAborted();
  progress("Menganalisis foto…");
  await new Promise(resolve => setTimeout(resolve, 40));
  signal.throwIfAborted();
  const input = new ort.Tensor("float32", data, [1, 3, SIDE, SIDE]);
  const result = await model.run({pixel_values: input}, ["last_hidden_state"]);
  signal.throwIfAborted();
  const tokens = result.last_hidden_state.data;
  if (!(tokens instanceof Float32Array)) throw Error("Invalid token type");
  return {tokens, head};
}
