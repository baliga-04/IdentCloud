import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import sharp from "sharp";
import { analyzeRoboflow } from "../lib/roboflow";
import { POST } from "../app/api/analyze/route";

const pixels = Buffer.alloc(640 * 640 * 3, 125);
const signal = new AbortController().signal;

function mockService(t: TestContext, reply: typeof fetch) {
  const old = process.env.ROBOFLOW_API_KEY;
  t.after(() => {
    if (old === undefined) delete process.env.ROBOFLOW_API_KEY;
    else process.env.ROBOFLOW_API_KEY = old;
  });
  process.env.ROBOFLOW_API_KEY = "mock-only";
  return t.mock.method(globalThis, "fetch", reply);
}

test("no outbound request without configuration, valid dimensions and an active request", async t => {
  const service = mockService(t, async () => Response.json({ predictions: [] }));
  await assert.rejects(analyzeRoboflow(Buffer.alloc(3), signal));
  await assert.rejects(analyzeRoboflow(pixels, AbortSignal.abort()));
  delete process.env.ROBOFLOW_API_KEY;
  await assert.rejects(analyzeRoboflow(pixels, signal));
  assert.equal(service.mock.callCount(), 0);
});

test("the route keeps the default local and requires a key, same origin and explicit opt-in", async t => {
  const service = mockService(t, async () => Response.json({ predictions: [] }));
  const png = await sharp(pixels, { raw: { width: 640, height: 640, channels: 3 } }).png().toBuffer();
  const origin = process.env.APP_ORIGIN || "http://localhost";
  const remote = { "x-identcloud-provider": "roboflow" };
  const send = (headers: Record<string, string>) => POST(new Request(origin + "/api/analyze", {
    method: "POST", headers: { "content-type": "image/png", ...headers }, body: Uint8Array.from(png),
  }));
  assert.notEqual((await (await send({ origin })).json()).mode, "roboflow");
  assert.equal((await send(remote)).status, 403);
  assert.equal((await send({ ...remote, origin: "https://elsewhere.example" })).status, 403);
  assert.equal(service.mock.callCount(), 0);
  assert.equal((await (await send({ ...remote, origin })).json()).mode, "roboflow");
  delete process.env.ROBOFLOW_API_KEY;
  assert.equal((await send({ ...remote, origin })).status, 403);
  assert.equal(service.mock.callCount(), 1);
});

test("posts a fresh JPEG only to the specified hosted model and aggregates duplicate detections", async t => {
  const service = mockService(t, async () => Response.json({ predictions: [
    { class: "cirrus", confidence: 0.62 },
    { class: "cumulus", confidence: 0.8 },
    { class: "cumulus", confidence: 0.87 },
    { class: "stratus", confidence: 0.41 },
    { class: "altostratus", confidence: 0.1 },
  ] }));
  const result = await analyzeRoboflow(pixels, signal);
  assert.equal(service.mock.callCount(), 1);
  const [url, options] = service.mock.calls[0].arguments;
  assert.equal(url, "https://serverless.roboflow.com/cloud-classification-mf91q-9e2lz/1");
  assert.equal(options?.method, "POST");
  assert.equal(options?.cache, "no-store");
  assert.equal(options?.redirect, "error");
  assert.equal(new Headers(options?.headers).get("authorization"), "Bearer mock-only");
  assert.equal(new Headers(options?.headers).get("content-type"), "application/x-www-form-urlencoded");
  assert.ok(options?.signal instanceof AbortSignal);
  assert.equal(typeof options?.body, "string");
  const photo = await sharp(Buffer.from(String(options?.body), "base64")).metadata();
  assert.deepEqual([photo.format, photo.width, photo.height, photo.exif], ["jpeg", 640, 640, undefined]);
  assert.equal(result.status, "identified");
  assert.equal(result.name, "Cumulus");
  assert.equal(result.mode, "roboflow");
  assert.deepEqual(result.alternatives, ["Cirrus", "Stratus"]);
  assert.equal("confidence" in result, false);
});

test("no detections, weak evidence and competing genera lead to abstention", async t => {
  let predictions: { class: string, confidence: number }[] = [];
  mockService(t, async () => Response.json({ predictions }));
  assert.equal((await analyzeRoboflow(pixels, signal)).status, "uncertain");
  predictions = [{ class: "cirrus", confidence: 0.5 }];
  assert.equal((await analyzeRoboflow(pixels, signal)).status, "uncertain");
  predictions = [{ class: "cirrus", confidence: 0.81 }, { class: "cumulus", confidence: 0.82 }];
  const result = await analyzeRoboflow(pixels, signal);
  assert.equal(result.status, "uncertain");
  assert.equal(result.name, undefined);
  assert.deepEqual(result.alternatives, ["Cumulus", "Cirrus"]);
});

test("rejects invalid names, scores, schema, oversized responses and service errors without echoing data", async t => {
  const replies = [
    Response.json({ predictions: [{ class: "other", confidence: 0.9 }] }),
    Response.json({ predictions: [{ class: "stratus", confidence: 3 }] }),
    Response.json({ predictions: [{ class: "stratus", confidence: "0.9" }] }),
    Response.json({ predictions: {} }),
    Response.json({ predictions: [], extra: "x".repeat(256 * 1024) }),
    Response.json({ message: "mock-only" }, { status: 403 }),
    new Response("mock-only", { status: 429 }),
    new Response("invalid", { headers: { "Content-Type": "application/json" } }),
  ];
  mockService(t, async () => {
    const reply = replies.shift();
    if (!reply) throw new Error("mock-only");
    return reply;
  });
  const cases = replies.length + 1;
  for (let i = 0; i < cases; i++) {
    await assert.rejects(analyzeRoboflow(pixels, signal), { message: "Analisis Roboflow gagal." });
  }
});
