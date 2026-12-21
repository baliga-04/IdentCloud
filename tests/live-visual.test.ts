import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { env, InferenceSession, Tensor } from "onnxruntime-web/wasm";
import sharp from "sharp";
import {
  area, checkScene, classifyFeatures, classifyTokens, labels, poolTokens, SIDE, type Head,
} from "../lib/classifier";
import type { LiveVisual, WeatherData } from "../lib/live-contract";
import { crossCheck } from "../lib/live-reasoning";
import { describePrediction, inspectFrame, inspectLivePhoto, resemblesTrainingSky } from "../lib/live-visual";

function pixelsFor(path: string) {
  return sharp(path).removeAlpha().resize(SIDE, SIDE, { fit: "fill" }).raw();
}

test("Live • foto gelap, silau, terhalang, bukan langit dan bidang kosong", () => {
  const solid = (rgb: number[]) => Uint8Array.from({ length: area * 3 }, (_, i) => rgb[i % 3]);
  const blocked = solid([130, 170, 230]);
  blocked.fill(0, 0, blocked.length / 2);
  assert.match(inspectFrame(blocked).issue!, /terhalang/);
  assert.match(inspectFrame(solid([9, 8, 7])).issue!, /gelap/);
  assert.match(inspectFrame(solid([255, 255, 255])).issue!, /terang/);
  assert.match(inspectFrame(solid([30, 180, 40])).issue!, /Langit sulit/);
  assert.match(inspectFrame(solid([72, 144, 240])).issue!, /bidang biru/i);
  assert.throws(() => inspectFrame(new Uint8Array(area)));
});

test("Live • blur pada foto langit biru disaring tanpa mengubah aturan galeri", async () => {
  const blueBlur = await pixelsFor("public/hero.webp").blur(12).toBuffer();
  assert.equal(checkScene(blueBlur), undefined);
  assert.match(inspectFrame(blueBlur).issue!, /fokus/);
});

test("Live • ukuran berlebihan dan pembatalan berhenti sebelum dekode kanvas", async () => {
  const invalid = { naturalWidth: 6_000, naturalHeight: 6_000 } as HTMLImageElement;
  const result = await inspectLivePhoto(invalid, new AbortController().signal, () => assert.fail());
  assert.equal(result.name, undefined);
  assert.deepEqual(result.alternatives, []);
  await assert.rejects(inspectLivePhoto(invalid, AbortSignal.abort(), () => assert.fail()), { name: "AbortError" });
});

test("Live • ONNX Web menerima foto langit dan menolak pola papan catur kelabu", async () => {
  // Live capture uses WASM in both deployments. Native int8 kernels can
  // disagree at the abstention threshold across build hosts.
  env.wasm.numThreads = 1;
  const model = await InferenceSession.create(await readFile("models/siglip2.onnx"), { executionProviders: ["wasm"] });
  const head: Head = JSON.parse(await readFile("models/head.json", "utf8"));
  // Negative control: the same greys as an overcast photograph pass the pixel checks.
  const board = Uint8Array.from({ length: area * 3 }, (_, i) => {
    const x = Math.floor(i / 3) % SIDE, y = Math.floor(i / (3 * SIDE));
    return (Math.floor(x / 28) + Math.floor(y / 28)) % 2 ? 140 : 210;
  });
  try {
    for (const [label, pixels] of [
      ["Cumulus", await pixelsFor("public/hero.webp").toBuffer()],
      ["Cirrus", await pixelsFor("public/clouds/cirrus.webp").toBuffer()],
      ["papan", board],
    ] as const) {
      const frame = inspectFrame(pixels);
      assert.equal(frame.issue, undefined, label);
      const rgb = Float32Array.from({ length: area * 3 }, (_, i) =>
        pixels[3 * (i % area) + Math.floor(i / area)] / 127.5 - 1);
      const output = await model.run({ pixel_values: new Tensor("float32", rgb, [1, 3, SIDE, SIDE]) }, ["last_hidden_state"]);
      const tokens = output.last_hidden_state.data;
      assert.ok(tokens instanceof Float32Array);
      const vector = poolTokens(tokens);
      assert.equal(resemblesTrainingSky(vector, head), label !== "papan", label);
      const scores = classifyFeatures(vector, head);
      assert.deepEqual(scores, classifyTokens(tokens, head));
      if (label !== "papan") {
        const prediction = describePrediction(scores, frame.features, []);
        assert.equal(prediction.name, label);
        assert.ok(prediction.features.includes(frame.features[0]));
        assert.equal("score" in prediction, false);
      }
    }
  } finally {
    await model.release();
  }
});

// Synthetic ranking and local model forecasts for deterministic decision tests.
function scores(probabilities: Record<string, number>) {
  return labels.map(name => probabilities[name] ?? 0);
}

test("Live • pisahkan pesaing model dari dua dugaan di area berbeda", () => {
  const ranking = scores({ Cirrus: .84, Cirrostratus: .16 });
  const single = describePrediction(ranking, [], []);
  assert.equal(single.confidence, "kuat");
  assert.deepEqual(single.alternatives, ["Cirrostratus"]);
  assert.doesNotMatch(single.features.join(" "), /bersamaan/);
  const mixed = describePrediction(ranking, [], [
    { position: "atas", name: "Cirrus" }, { position: "bawah", name: "Cumulus" },
  ]);
  assert.equal(mixed.name, "Cirrus");
  assert.equal(mixed.confidence, "terbatas");
  assert.deepEqual(mixed.alternatives, ["Cumulus", "Cirrostratus"]);
  assert.match(mixed.features.join(" "), /Cirrus di atas dan Cumulus di bawah/);
  const tie = describePrediction(scores({ Cirrus: .54, Cirrostratus: .46 }), [], []);
  assert.equal(tie.name, undefined);
  assert.equal(tie.confidence, "tidak cukup");
  assert.deepEqual(tie.alternatives, ["Cirrus", "Cirrostratus"]);
  const trail = describePrediction(scores({ Contrail: .95, Cirrus: .05 }), [], []);
  assert.equal(trail.name, undefined);
  assert.deepEqual(trail.alternatives, []);
});

function fixture(overrides: Partial<WeatherData> = {}): WeatherData {
  const validAt = Date.UTC(2026, 5, 1, 4);
  return {
    source: "Prakiraan sintetis untuk uji", url: "https://example.test/", validAt,
    receivedAt: validAt, fetchedAt: validAt, resolutionKm: 25, distanceKm: 3,
    total: 90, low: 0, mid: 0, high: 90, precipitation: 0, isDay: true, warnings: [],
    ...overrides,
  };
}

const cirrus: LiveVisual = { name: "Cirrus", alternatives: ["Cumulus"], confidence: "terbatas", message: "", features: [] };
const unknown = "Belum dapat memvalidasi";

test("Live • prakiraan mendukung atau bertentangan tanpa mengubah urutan model", () => {
  const before = structuredClone(cirrus);
  const check = crossCheck(cirrus, fixture());
  assert.equal(check.status, "Mendukung");
  assert.match(check.explanation, /tinggi 90%/);
  assert.equal(crossCheck(cirrus, fixture({ low: 90, high: 0 })).status, "Bertentangan");
  assert.equal(crossCheck(cirrus, fixture({ high: 0, total: 0 })).status, "Bertentangan");
  assert.deepEqual(cirrus, before);
});

test("Live • malam, beberapa lapisan, tutupan total saja atau foto ambigu tidak memvalidasi genus", () => {
  for (const data of [{ isDay: false }, { low: 60 }, { high: 0 }, { high: 30 }, { high: NaN }]) {
    assert.equal(crossCheck(cirrus, fixture(data)).status, unknown);
  }
  assert.equal(crossCheck({ ...cirrus, name: undefined }, fixture()).status, unknown);
  assert.equal(crossCheck({ ...cirrus, confidence: "tidak cukup" }, fixture()).status, unknown);
});

test("Live • awan pembawa hujan memerlukan lebih dari satu petunjuk prakiraan", () => {
  const cb = { ...cirrus, name: "Cumulonimbus" };
  const ns = { ...cirrus, name: "Nimbostratus" };
  assert.equal(crossCheck(cb, fixture({ precipitation: 1 })).status, unknown);
  assert.equal(crossCheck(cb, fixture({ low: 70, mid: 80 })).status, unknown);
  assert.equal(crossCheck(cb, fixture({ low: 70, mid: 80, precipitation: 2 })).status, "Mendukung");
  assert.equal(crossCheck(ns, fixture({ mid: 85 })).status, unknown);
  assert.equal(crossCheck(ns, fixture({ mid: 85, precipitation: 1 })).status, "Mendukung");
});
