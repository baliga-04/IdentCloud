import assert from "node:assert/strict";
import test from "node:test";
import { isOfflineAsset } from "../lib/offline";

test("Paket offline hanya menerima aset statis IdentCloud", () => {
  for (const path of [
    "/clouds/cirrus.webp", "/clouds/thumbs/stratus.webp", "/clouds/practice/cumulus.webp",
    "/assets/index-4bXw.js", "/models/head.json", "/models/0dd31785a271/0.bin",
    "/ort/1.31.1/ort-wasm-simd-threaded.wasm", "/ort/1.31.1/ort.wasm.min.mjs",
  ]) assert.equal(isOfflineAsset(path), true, path);
  for (const path of [
    "/api/analyze", "/journal.json", "/uploads/picture.webp", "//example.com/assets/x.js",
    "/assets/../private.js", "/clouds/cirrus.webp?token=1", "blob:example", "/assets/photos.zip",
  ]) assert.equal(isOfflineAsset(path), false, path);
});
