import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { POST } from "../app/api/analyze/route";
import config from "../next.config";
import { proxy } from "../proxy";

test("HTML gets a fresh server-generated CSP and cannot be cached", () => {
  const policies = new Set();
  for (let i = 0; i < 2; i++) {
    const res = proxy(new NextRequest("http://localhost/", {
      headers: { "content-security-policy": "default-src *" },
    }));
    const policy = res.headers.get("content-security-policy") ?? "";
    assert.match(policy, /script-src 'self' 'nonce-[A-Za-z0-9+/]{24}' 'strict-dynamic'/);
    assert.match(policy, /script-src [^;]*'wasm-unsafe-eval'/);
    assert.match(policy, /form-action 'self'(?:;|$)/);
    if (process.env.NODE_ENV !== "development") {
      assert.doesNotMatch(policy, /script-src [^;]*'unsafe-eval'/);
      assert.match(policy, /connect-src 'self'(?:;|$)/);
    }
    assert.doesNotMatch(policy, /script-src [^;]*'unsafe-inline'/);
    assert.match(policy, /frame-ancestors 'none'/);
    assert.match(policy, /object-src 'none'/);
    assert.match(policy, /img-src 'self' blob:/);
    assert.match(res.headers.get("cache-control") ?? "", /no-store/);
    assert.equal(res.headers.get("x-middleware-request-content-security-policy"), policy);
    policies.add(policy);
  }
  assert.equal(policies.size, 2);
});

test("camera and location are same-origin only, microphone and API caching disabled", async () => {
  const rules = await config.headers!();
  const values = new Headers();
  for (const rule of rules) for (const { key, value } of rule.headers) values.set(key, value);
  assert.equal(values.get("permissions-policy"), "camera=(self), microphone=(), geolocation=(self)");
  assert.equal(values.get("x-frame-options"), "DENY");
  assert.equal(values.get("x-content-type-options"), "nosniff");
  assert.equal(values.get("referrer-policy"), "no-referrer");
  assert.equal(values.get("cross-origin-resource-policy"), "same-origin");
  assert.equal(values.get("access-control-allow-origin"), null);
  assert.match(values.get("cache-control") ?? "", /no-store/);
  assert.ok(rules.some(rule => rule.source === "/api/:path*" &&
    rule.headers.some(({ key, value }) => key === "Cache-Control" && value === "private, no-store")));
  assert.equal(config.images?.unoptimized, true);
});

test("busy API returns a retry hint and releases both slots on cancellation", async () => {
  const controller = new AbortController();
  function pending() {
    const init = {
      method: "POST", headers: { "content-type": "image/png" }, signal: controller.signal,
      body: new ReadableStream<Uint8Array>(), duplex: "half",
    };
    return POST(new Request("http://localhost/api/analyze", init));
  }
  const first = pending();
  const second = pending();
  try {
    const res = await pending();
    assert.equal(res.status, 429);
    assert.ok(Number(res.headers.get("retry-after")) > 0);
    assert.match(res.headers.get("cache-control") ?? "", /no-store/);
  } finally {
    controller.abort();
    await Promise.all([first, second]);
  }
  await new Promise<void>(resolve => setImmediate(resolve));
  const retry = await POST(new Request("http://localhost/api/analyze", { method: "POST" }));
  assert.equal(retry.status, 415);
});
