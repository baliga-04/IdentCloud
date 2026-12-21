import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { isOfflineAsset } from "../lib/offline";

test("Paket offline hanya menerima aset statis IdentCloud", () => {
  for (const path of [
    "/clouds/cirrus.webp", "/clouds/thumbs/stratus.webp", "/clouds/practice/cumulus.webp",
    "/assets/index-4bXw.js", "/models/head.json", "/models/0dd31785a271/0.bin",
    "/ort/1.31.1/ort-wasm-simd-threaded.wasm", "/ort/1.31.1/ort.wasm.min.mjs",
  ]) assert.equal(isOfflineAsset(path), true, path);
  for (const path of [
    "/api/analyze", "/api/live-weather", "/api/live-weather?test=fixture",
    "/journal.json", "/uploads/picture.webp", "//example.com/assets/x.js",
    "/assets/../private.js", "/clouds/cirrus.webp?token=1", "blob:example", "/assets/photos.zip",
  ]) assert.equal(isOfflineAsset(path), false, path);
});

test("Service worker melewatkan seluruh permintaan API tanpa menggunakan paket offline", async () => {
  const origin = "https://identcloud.test";
  type Handler = (event: { request: Request; respondWith: () => void }) => void;
  let onFetch: Handler | undefined;
  const self = {
    location: { origin },
    addEventListener(name: string, handler: Handler) {
      if (name === "fetch") onFetch = handler;
    },
  };
  runInNewContext(await readFile("scripts/offline-worker.js", "utf8"), { self, URL });
  assert.ok(onFetch);
  for (const path of ["/api/analyze", "/api/live-weather"]) {
    for (const method of ["POST", "GET"]) {
      const request = new Request(origin + path, { method });
      onFetch({ request, respondWith: () => assert.fail(method + " " + path) });
    }
  }
});
