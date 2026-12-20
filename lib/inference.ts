import path from "node:path";
import { readFile } from "node:fs/promises";
import { InferenceSession, Tensor } from "onnxruntime-node";
import type { Analysis } from "./contract";
import { SIDE } from "./photo";

import {type Head,labels,area,checkScene,interpret,classifyTokens} from "./classifier";
export {checkScene,interpret,classifyTokens} from "./classifier";
let session: Promise<[InferenceSession, Head]> | undefined;

async function loadHead(): Promise<Head> {
  const head: Head = JSON.parse(await readFile(path.join(process.cwd(), "models", "head.json"), "utf8"));
  const vector = (v: number[]) => v.length === 768 && v.every(Number.isFinite);
  const classes = labels.filter(s => s !== "Clear Sky");
  if (!vector(head.center) || classes.length !== head.labels.length ||
      !classes.every(s => head.labels.includes(s)) || head.weight.length !== classes.length ||
      !head.weight.every(vector) || head.bias.length !== classes.length || !head.bias.every(Number.isFinite)) {
    throw new Error("Invalid classification head");
  }
  return head;
}

function getSession() {
  session ??= Promise.all([InferenceSession.create(path.join(process.cwd(), "models", "siglip2.onnx"), {
    executionProviders: ["cpu"], intraOpNumThreads: 3, interOpNumThreads: 1,
  }), loadHead()]).catch((error) => {
    session = undefined;
    throw error;
  });
  return session;
}

export async function analyze(pixels: Buffer, signal: AbortSignal, strict = false): Promise<Analysis> {
  signal.throwIfAborted();
  if (process.env.AWAN_MODE === "demo") return {
    mode: "demo", status: "identified", name: "Cumulus", alternatives: ["Stratocumulus"],
    message: "Demo saja. Contoh tetap ini tidak berasal dari analisis foto Anda.",
  };
  const rejected = checkScene(pixels);
  if (rejected) return rejected;
  const [model, head] = await getSession();
  signal.throwIfAborted();
  const data = new Float32Array(area * 3);
  for (let i = 0; i < area; i++) {
    data[i] = pixels[i * 3] / 127.5 - 1;
    data[i + area] = pixels[i * 3 + 1] / 127.5 - 1;
    data[i + area * 2] = pixels[i * 3 + 2] / 127.5 - 1;
  }
  const input = new Tensor("float32", data, [1, 3, SIDE, SIDE]);
  const result = await model.run({ pixel_values: input }, ["last_hidden_state"]);
  signal.throwIfAborted();
  const output = result.last_hidden_state;
  if (output.type !== "float32" || !(output.data instanceof Float32Array)) throw new Error("Invalid model type");
  return interpret(classifyTokens(output.data, head), strict);
}
