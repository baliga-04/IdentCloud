import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

// Next serves public/ directly. Vite copies the same assets to the static site.
const bytes = await readFile("models/siglip2.onnx");
const hash = createHash("sha256").update(bytes).digest("hex");
if (hash !== "0dd31785a2713f1113ef2272472165c69d580473dae38d7b47568ac587795e70") {
  throw Error("Periksa kembali model SigLIP 2 sebelum publikasi.");
}
const dir = "public/models/" + hash.slice(0, 12);
await mkdir(dir, { recursive: true });
const chunk = 20 * 1024 * 1024;
for (let i = 0; i * chunk < bytes.length; ++i) {
  await writeFile(dir + "/" + i + ".bin", bytes.subarray(i * chunk, (i+1) * chunk));
}
await copyFile("models/head.json", "public/models/head.json");
const ortDir = "public/ort/1.31.1";
await mkdir(ortDir, {recursive:true});
for (const file of ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
  await copyFile("node_modules/onnxruntime-web/dist/" + file, ortDir + "/" + file);
}

await writeFile("public/models/version.txt", hash.slice(0,12));
