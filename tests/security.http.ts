// Run separately against the locally built production server.
import { test } from "node:test";
import assert from "node:assert/strict";

const origin = new URL("http://127.0.0.1");
origin.port = process.env.PORT || "3210";
const local = (path: string, options?: RequestInit) =>
  fetch(new URL(path, origin), { ...options, redirect: "error", signal: AbortSignal.timeout(10_000) });

test("production HTML script nonces match each response and change on reload", async () => {
  const seen = new Set();
  for (let i = 0; i < 2; i++) {
    const res = await local("/");
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-powered-by"), null);
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.match(res.headers.get("cache-control") ?? "", /no-store/);
    assert.match(res.headers.get("permissions-policy") ?? "", /camera=\(self\)/);
    const csp = res.headers.get("content-security-policy") ?? "";
    const nonce = csp.match(/'nonce-([^']+)'/)?.[1];
    assert.ok(nonce);
    assert.doesNotMatch(csp, /script-src [^;]*'unsafe-(eval|inline)'/);
    const scripts = (await res.text()).match(/<script\b[^>]*>/gi) ?? [];
    assert.ok(scripts.length > 0);
    for (const tag of scripts) assert.ok(tag.includes(`nonce="${nonce}"`), "missing or invalid script nonce");
    seen.add(nonce);
  }
  assert.equal(seen.size, 2);
});

test("analysis errors stay private and do not allow cross-origin access", async () => {
  for (const [source, expected] of [[origin.origin, 415], ["https://example.invalid", 403]] as const) {
    const res = await local("/api/analyze", {
      method: "POST", body: "not a photo", headers: { origin: source, "content-type": "text/plain" },
    });
    assert.equal(res.status, expected);
    assert.match(res.headers.get("cache-control") ?? "", /no-store/);
    assert.equal(res.headers.get("access-control-allow-origin"), null);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.deepEqual(Object.keys(await res.json()), ["error"]);
  }
});
