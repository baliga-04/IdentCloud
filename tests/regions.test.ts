import assert from "node:assert/strict";
import { test } from "node:test";
import type { Analysis } from "../lib/contract";
import { centerRegion, fitRegion, identifiedGenera, regionLabel, suggestRegions } from "../lib/regions";

test("bingkai manual tetap berada dalam foto dengan ukuran minimal per sisi", () => {
  const size = { width: 1200, height: 800 };
  assert.deepEqual(centerRegion(size), { x: 240, y: 160, width: 720, height: 480 });
  assert.deepEqual(fitRegion(size, { x: -10, y: 799, width: 2000, height: 2 }),
    { x: 0, y: 704, width: 1200, height: 96 });
  assert.deepEqual(fitRegion(size, { x: 1300, y: -1, width: 96.2, height: 360.7 }),
    { x: 1104, y: 0, width: 96, height: 361 });
});

test("saran otomatis mencakup foto utuh tanpa tumpang tindih atau celah piksel", () => {
  for (const [width, height, count] of [
    [96, 96, 0], [191, 188, 0], [192, 96, 2], [96, 193, 2], [192, 192, 4],
    [245, 193, 4], [1201, 799, 4], [288, 96, 3], [96, 290, 3], [188, 8192, 4], [8192, 99, 4],
  ]) {
    const size = { width, height };
    const regions = suggestRegions(size);
    assert.equal(regions.length, count);
    if (!count) continue;
    assert.equal(regions.reduce((total, r) => total + r.width * r.height, 0), width * height);
    for (const [i, r] of regions.entries()) {
      assert.deepEqual(fitRegion(size, r), r);
      for (const other of regions.slice(i + 1)) {
        assert.ok(r.x + r.width <= other.x || other.x + other.width <= r.x ||
          r.y + r.height <= other.y || other.y + other.height <= r.y);
      }
    }
  }
});

test("label jurnal mengikuti posisi terbaru tiap area", () => {
  const size = { width: 1200, height: 800 };
  const regions = suggestRegions(size);
  assert.equal(regionLabel(size, regions[0], 0), "Area 1 · kiri atas");
  assert.equal(regionLabel(size, regions[3], 3), "Area 4 · kanan bawah");
  assert.equal(regionLabel(size, centerRegion(size), 3), "Area 4 · tengah");
});

test("perbandingan antararea hanya menggunakan genus unik dari hasil identifikasi nyata", () => {
  const sample: Analysis = {
    status: "identified", name: "Cumulus", mode: "local", message: "", alternatives: ["Altocumulus"],
  };
  const results: Analysis[] = [
    sample, sample,
    { ...sample, status: "uncertain", name: undefined, alternatives: ["Cirrus", "Stratus"] },
    { ...sample, status: "clear", name: undefined },
    { ...sample, status: "contrail", name: "Contrail" },
    { ...sample, mode: "demo", name: "Stratus" },
    { ...sample, name: "Lainnya" },
  ];
  assert.deepEqual(identifiedGenera(results), ["Cumulus"]);
  assert.deepEqual(identifiedGenera([...results, { ...sample, name: "Cirrus" }]), ["Cumulus", "Cirrus"]);
});
