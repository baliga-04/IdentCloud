import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { POST } from "../app/api/analyze/route";
import { interpret } from "../lib/inference";
import { MAX_BYTES, photoPixels, SIDE } from "../lib/photo";

function request(data: Buffer, mime = "image/png", headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/analyze", {
    method: "POST", headers: { "content-type": mime, ...headers }, body: Uint8Array.from(data),
  });
}

function image(background: string, width = 192) {
  return sharp({ create: { width, height: 120, channels: 3, background } });
}

test("supports JPEG, PNG and WebP with orientation and EXIF stripped to raw RGB", async () => {
  for (const format of ["jpeg", "png", "webp"] as const) {
    const bytes = await image("red").withMetadata({ orientation: 6 }).toFormat(format).toBuffer();
    const pixels = await photoPixels(request(bytes, "image/" + format), new AbortController().signal);
    assert.equal(pixels.length, SIDE * SIDE * 3);
    assert.ok(pixels[0] > 240 && pixels[1] < 10 && pixels[2] < 10);
    assert.equal(pixels.includes("Exif"), false);
  }
});

test("rejects malformed files and MIME mismatches, no caching", async () => {
  const png = await image("red").png().toBuffer();
  for (const [bytes, mime, status] of [
    [Buffer.from("<svg></svg>"), "image/svg+xml", 415],
    [Buffer.from("<svg>invalid</svg>"), "image/jpeg", 415],
    [png, "image/webp", 415],
    [png.subarray(0, 19), "image/png", 422],
    [Buffer.alloc(0), "image/png", 422],
  ] as const) {
    const response = await POST(request(bytes, mime));
    assert.equal(response.status, status);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    assert.deepEqual(Object.keys(await response.json()), ["error"]);
  }
});

test("limits encoded length, streamed bytes, and decoded dimensions", async () => {
  const tiny = Buffer.from("x");
  assert.equal((await POST(request(tiny, "image/png", { "content-length": String(MAX_BYTES + 1) }))).status, 413);
  assert.equal((await POST(request(Buffer.alloc(MAX_BYTES + 1)))).status, 413);
  assert.equal((await POST(request(await image("red", 8193).png().toBuffer()))).status, 413);
  assert.equal((await POST(request(await image("red", 50).png().toBuffer()))).status, 422);
});

test("disallows mismatched origins and cross-site uploads", async () => {
  const fake = Buffer.alloc(3);
  assert.equal((await POST(request(fake, "image/png", { origin: "https://example.test" }))).status, 403);
  assert.equal((await POST(request(fake, "image/png", { "sec-fetch-site": "cross-site" }))).status, 403);
});

test("handles aborted requests", async () => {
  const controller = new AbortController();
  controller.abort();
  const body = new Request(request(Buffer.from("test")), { signal: controller.signal });
  assert.equal((await POST(body)).status, 504);
});

test("recognizes flat low-contrast photos and implausible scenes", async () => {
  const gray = await POST(request(await image("#a1a1a1").png().toBuffer()));
  assert.equal((await gray.json()).status, "blurry");
  const green = await POST(request(await image("green").png().toBuffer()));
  assert.equal((await green.json()).status, "not_sky");
});

test("demo is explicit, labelled and never returns a score", async () => {
  const previous = process.env.AWAN_MODE;
  try {
    process.env.AWAN_MODE = "demo";
    const response = await POST(request(await image("blue").png().toBuffer()));
    const result = await response.json();
    assert.equal(result.mode, "demo");
    assert.match(result.message, /Demo/);
    assert.equal("score" in result, false);
  } finally {
    if (previous === undefined) delete process.env.AWAN_MODE;
    else process.env.AWAN_MODE = previous;
  }
});

test("model label order, ambiguity, invalid output and non-genus handling", () => {
  const scores = Array(12).fill(0);
  assert.throws(() => interpret(scores));
  assert.throws(() => interpret([NaN]));
  scores[5] = 1;
  assert.equal(interpret(scores).status, "clear");
  scores[5] = 0;
  scores[6] = 1;
  assert.equal(interpret(scores).status, "contrail");
  scores[6] = 0;
  scores[8] = 0.52;
  scores[7] = 0.48;
  assert.equal(interpret(scores).status, "uncertain");
  assert.deepEqual(interpret(scores).alternatives, ["Cumulus", "Cumulonimbus"]);
  scores[8] = 0.72;
  scores[7] = 0.28;
  assert.equal(interpret(scores).name, "Cumulus");
  assert.deepEqual(interpret(scores).alternatives, ["Cumulonimbus"]);
  assert.equal(interpret(scores, true).status, "uncertain");
  assert.deepEqual(interpret(scores, true).alternatives, ["Cumulus","Cumulonimbus"]);
  scores[8] = 0.86;
  scores[7] = 0.14;
  assert.equal(interpret(scores, true).name, "Cumulus");
});

test("local ONNX model recognizes Cumulus in the bundled sky illustration", async () => {
  const photo = await readFile("public/hero.webp");
  const response = await POST(request(photo, "image/webp"));
  const result = await response.json();
  assert.equal(response.status, 200, result.error);
  assert.equal(result.mode, "local");
  assert.equal(result.status, "identified");
  assert.equal(result.name, "Cumulus");
});

test("process budget returns Retry-After and cannot be bypassed by changing forwarded IP", async () => {
  let response;
  for (let i = 0; i <= 60; i++) {
    response = await POST(request(Buffer.from("x"), "text/plain", { "x-forwarded-for": "192.0.2." + i }));
    if (response.status === 429) break;
  }
  assert.equal(response?.status, 429);
  assert.ok(Number(response?.headers.get("retry-after")) > 0);
});
