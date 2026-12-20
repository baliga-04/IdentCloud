import { readFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";

const endpoint = "http://127.0.0.1:3210/api/analyze";
const names = ["Altocumulus", "Altostratus", "Cirrocumulus", "Cirrostratus", "Cirrus",
  "Cumulonimbus", "Cumulus", "Nimbostratus", "Stratocumulus", "Stratus"];
let matches = 0;
for (const reference of names) {
  const body = await readFile(new URL("../public/clouds/" + reference.toLowerCase() + ".webp", import.meta.url));
  const start = performance.now();
  const response = await fetch(endpoint, {
    method: "POST", headers: {"Content-Type": "image/webp"}, body, signal: AbortSignal.timeout(20000),
  });
  const result = await response.json();
  if (!response.ok || result.mode !== "local") throw Error(reference + ": " + JSON.stringify(result));
  if (reference === result.name) matches++;
  console.log(reference, "->", result.name ?? result.status, Math.round(performance.now() - start), "ms");
}
console.log(matches + "/10 cocok pada contoh katalog. Ini bukan pengukuran akurasi umum.");
