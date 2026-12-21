import assert from "node:assert/strict";
import { test } from "node:test";
import { createWeatherHandler } from "../lib/live-weather";
import { MAX_CAPTURE_AGE_MS, weatherRequest, type WeatherData } from "../lib/live-contract";

// Synthetic fixtures only. The location, time and values are not actual observations.
const hour = Date.UTC(2026, 4, 12, 8);
const capturedAt = hour + 28 * 60_000;
const origin = "https://test.invalid";
const input = {
  capturedAt, fix: { latitude: -5.4, longitude: 105.3, accuracy: 12, timestamp: capturedAt - 500 },
};

function request(body: unknown = input, headers: Record<string, string> = {}, query = "") {
  return new Request(origin + "/api/live-weather" + query, {
    method: "POST", headers: { origin, "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

function fixture() {
  return {
    latitude: -5.45, longitude: 105.35, utc_offset_seconds: 0,
    hourly_units: {
      time: "unixtime", cloud_cover: "%", cloud_cover_low: "%", cloud_cover_mid: "%",
      cloud_cover_high: "%", precipitation: "mm", is_day: "",
    },
    hourly: {
      time: [hour / 1000 - 3600, hour / 1000, hour / 1000 + 3600],
      cloud_cover: [23, 85, 90], cloud_cover_low: [21, 74, 80], cloud_cover_mid: [0, 54, 36],
      cloud_cover_high: [6, 4, 13], precipitation: [0, 0.2, 1.8], is_day: [1, 1, 0],
    },
  };
}

function privateResponse(response: Response) {
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("cross-origin-resource-policy"), "same-origin");
  assert.equal(response.headers.get("access-control-allow-origin"), null);
}

test("Label prakiraan, jam terdekat, satuan, jarak grid, dan cache terpisah dari metadata pemotret", async t => {
  let now = capturedAt;
  t.mock.method(Date, "now", () => now);
  const upstream = t.mock.method(globalThis, "fetch", async (url: URL, init: RequestInit) => {
    assert.equal(url.origin + url.pathname, "https://api.open-meteo.com/v1/forecast");
    assert.equal(url.searchParams.get("models"), "gfs_global");
    assert.equal(url.searchParams.get("latitude"), "-5.4");
    assert.equal(url.searchParams.get("longitude"), "105.3");
    assert.equal(url.searchParams.has("timestamp"), false);
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    assert.equal(init.headers, undefined);
    return Response.json(fixture());
  });
  const handler = createWeatherHandler();
  const rounded = weatherRequest({ capturedAt, fix: { ...input.fix, latitude: -5.4412, longitude: 105.2675 } });
  assert.deepEqual(rounded, input);
  const first = await handler(request(rounded), origin);
  assert.equal(first.status, 200);
  privateResponse(first);
  const data: WeatherData = await first.json();
  assert.match(data.source, /Prakiraan.*GFS.*Open-Meteo/);
  assert.equal(data.url, "https://open-meteo.com/en/docs/gfs-api");
  assert.equal(data.validAt, hour);
  assert.equal(data.fetchedAt, now);
  assert.ok(data.distanceKm > 7 && data.distanceKm < 9);
  assert.deepEqual([data.low, data.mid, data.high, data.total, data.precipitation, data.isDay], [74, 54, 4, 85, 0.2, true]);
  assert.doesNotMatch(JSON.stringify(data), /latitude|longitude|105\.3|capturedAt/);

  now += 30_000;
  const second: WeatherData = await (await handler(request({ ...input, fix: { ...input.fix, accuracy: 999 } }), origin)).json();
  assert.equal(second.receivedAt, now);
  assert.equal(second.fetchedAt, data.fetchedAt);
  assert.ok(second.warnings.some(w => w.includes("Akurasi")));
  assert.equal(upstream.mock.callCount(), 1);
  now += 5 * 60_000;
  await handler(request(), origin);
  assert.equal(upstream.mock.callCount(), 2);
  const next: WeatherData = await (await handler(request({ capturedAt: now, fix: { ...input.fix, timestamp: now } }), origin)).json();
  assert.equal(next.validAt, hour + 3600_000);
  assert.equal(next.isDay, false);
  assert.ok(next.warnings.some(w => w.includes("sesudah")));
  assert.equal(upstream.mock.callCount(), 3);
});

test("Tolak input di luar batas, lokasi usang atau presisi, sumber bebas, dan lintas asal sebelum fetch", async t => {
  t.mock.method(Date, "now", () => capturedAt);
  const upstream = t.mock.method(globalThis, "fetch", async () => Response.json(fixture()));
  const handler = createWeatherHandler();
  const old = capturedAt - MAX_CAPTURE_AGE_MS - 1;
  const future = capturedAt + 60_001;
  const cases: [Request, number][] = [
    [request(input, { origin: "https://other.invalid" }), 403],
    [request(input, { "sec-fetch-site": "cross-site" }), 403],
    [request(input, { "content-type": "image/jpeg" }), 415],
    [request(input, { "content-encoding": "gzip" }), 415],
    [request(input, {}, "?provider=other"), 400],
    [request("x".repeat(514)), 413],
    [request({ ...input, provider: "https://other.invalid" }), 422],
    [request({ ...input, fix: { ...input.fix, photo: "no" } }), 422],
    [request({ capturedAt: old, fix: { ...input.fix, timestamp: old } }), 422],
    [request({ capturedAt: future, fix: { ...input.fix, timestamp: future } }), 422],
  ];
  for (const fix of [{ accuracy: 0 }, { accuracy: 1001 }, { latitude: -5.4321 }, { longitude: 181 },
    { latitude: "0" }, { timestamp: capturedAt - 60_001 }, { timestamp: null }]) {
    cases.push([request({ ...input, fix: { ...input.fix, ...fix } }), 422]);
  }
  for (const [req, expected] of cases) {
    const result = await handler(req, origin);
    assert.equal(result.status, expected);
    privateResponse(result);
  }
  assert.equal(upstream.mock.callCount(), 0);
});

test("Tolak prakiraan lama, grid jauh, nilai hilang, atau satuan tidak sesuai", async t => {
  t.mock.method(Date, "now", () => capturedAt);
  const invalid = [
    (f: ReturnType<typeof fixture>) => { f.hourly.time = f.hourly.time.map(n => n - 7200); },
    (f: ReturnType<typeof fixture>) => { f.longitude += 1; },
    (f: ReturnType<typeof fixture>) => { f.hourly_units.precipitation = "inch"; },
    (f: ReturnType<typeof fixture>) => { f.hourly.precipitation[1] = -1; },
    (f: ReturnType<typeof fixture>) => { f.hourly.cloud_cover_low[1] = NaN; },
    (f: ReturnType<typeof fixture>) => { f.hourly.cloud_cover[1] = 101; },
    (f: ReturnType<typeof fixture>) => { f.hourly.cloud_cover_high.pop(); },
  ];
  const handler = createWeatherHandler();
  let data = fixture();
  t.mock.method(globalThis, "fetch", async () => Response.json(data));
  for (const change of invalid) {
    data = fixture();
    change(data);
    const response = await handler(request(), origin);
    assert.equal(response.status, 422);
    assert.deepEqual(await response.json(), { error: "forecast" });
    privateResponse(response);
  }
});

test("Batas waktu mencakup pembacaan body penyedia. Kegagalan tidak tersimpan atau diteruskan mentah", async t => {
  t.mock.method(Date, "now", () => capturedAt);
  let count = 0;
  t.mock.method(globalThis, "fetch", async () => {
    count++;
    if (count === 1) return new Response(new ReadableStream(), { headers: { "Content-Type": "application/json" } });
    if (count === 2) throw Error("private details");
    if (count === 3) return new Response("private details", { status: 503 });
    return Response.json(fixture());
  });
  const handler = createWeatherHandler(20);
  for (const expected of [504, 502, 502, 200]) {
    const result = await handler(request(), origin);
    assert.equal(result.status, expected);
    privateResponse(result);
    assert.doesNotMatch(await result.text(), /private details/);
  }
});

test("Anggaran instans membatasi permintaan sekalipun memakai cache", async t => {
  t.mock.method(Date, "now", () => capturedAt);
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json(fixture()));
  const handler = createWeatherHandler();
  for (let i = 0; i < 60; i++) assert.equal((await handler(request(), origin)).status, 200);
  const exhausted = await handler(request(), origin);
  assert.equal(exhausted.status, 429);
  assert.equal(exhausted.headers.get("retry-after"), "60");
  privateResponse(exhausted);
  assert.equal(fetch.mock.callCount(), 1);
});
