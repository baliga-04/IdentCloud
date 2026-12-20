import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const bytes = await readFile("models/siglip2.onnx");
const hash = createHash("sha256").update(bytes).digest("hex");
if (hash !== "0dd31785a2713f1113ef2272472165c69d580473dae38d7b47568ac587795e70") {
  throw Error("Periksa kembali model SigLIP 2 sebelum publikasi.");
}
const dir = "dist/models/" + hash.slice(0, 12);
await mkdir(dir, { recursive: true });
const chunk = 20 * 1024 * 1024;
for (let i = 0; i * chunk < bytes.length; ++i) {
  await writeFile(dir + "/" + i + ".bin", bytes.subarray(i * chunk, (i+1) * chunk));
}
await copyFile("models/head.json", "dist/models/head.json");
await copyFile("app/icon.svg", "dist/icon.svg");
await copyFile("scripts/offline-worker.js", "dist/sw.js");
const ortDir = "dist/ort/1.31.1";
await mkdir(ortDir, {recursive:true});
for (const file of ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
  await copyFile("node_modules/onnxruntime-web/dist/" + file, ortDir + "/" + file);
}
const sha = process.env.WORKERS_CI_COMMIT_SHA ?? "";
const release = /^[a-f0-9]{40}$/i.test(sha) ? "\n  X-IdentCloud-Release: " + sha.slice(0, 12) : "";
await writeFile("dist/_headers", `/*${release}
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(self), microphone=(), geolocation=(self)
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'
/models/${hash.slice(0,12)}/*
  Cache-Control: public, max-age=31536000, immutable
/ort/1.31.1/*
  Cache-Control: public, max-age=31536000, immutable
/assets/*
  Cache-Control: public, max-age=31536000, immutable
/sw.js
  Cache-Control: no-cache
/offline.json
  Cache-Control: no-cache
`);
