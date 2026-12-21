import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import type { WeatherData } from "../../lib/live-contract";

// Synthetic camera, positions and forecasts are confined to the test browser.
// The browser still decodes the camera JPEG and runs the real ONNX model.
type Scenario = "denied" | "stale" | "coarse" | "fresh";
type Lab = { reads: number; cameras: number; streams: MediaStream[]; fresh: boolean };
type LabWindow = Window & { lab: Lab };
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const notice = (page: Page) => page.getByRole("dialog").getByRole("alert");
const weather = "**/api/live-weather";
const noWeather = "Pemeriksaan data meteorologi tidak tersedia; hasil ini berdasarkan foto.";
const inference = { timeout: 180_000 };

async function setup(page: Page, frame: "dark" | "hero", positions: Scenario[], denyCamera = false) {
  await page.addInitScript(({ frame, positions, denyCamera }) => {
    const lab: Lab = { reads: 0, cameras: 0, streams: [], fresh: true };
    Object.assign(window, { lab });
    navigator.geolocation.getCurrentPosition = (success, fail, options) => {
      const scenario = positions[lab.reads++] ?? "fresh";
      if (options?.maximumAge !== 0 || !options.enableHighAccuracy) lab.fresh = false;
      if (scenario === "denied") {
        fail?.({ code: 1, message: "Simulasi", PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });
        return;
      }
      success({
        timestamp: Date.now() - (scenario === "stale" ? 120_000 : 0),
        coords: { latitude: -5.36271, longitude: 105.32417, accuracy: scenario === "coarse" ? 2000 : 16.2 },
      } as GeolocationPosition);
    };
    navigator.mediaDevices.getUserMedia = async () => {
      lab.cameras++;
      if (denyCamera) throw new DOMException("Simulasi", "NotAllowedError");
      const image = new Image();
      if (frame === "hero") {
        image.src = "/hero.webp";
        await image.decode();
      }
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth || 640;
      canvas.height = image.naturalHeight || 480;
      const context = canvas.getContext("2d")!;
      const stream = canvas.captureStream(10);
      lab.streams.push(stream);
      const timer = setInterval(() => {
        if (!stream.active) clearInterval(timer);
        else if (frame === "hero") context.drawImage(image, 0, 0);
        else context.fillRect(0, 0, canvas.width, canvas.height);
      }, 100);
      return stream;
    };
  }, { frame, positions, denyCamera });
  await page.goto("/");
  await page.getByRole("button", { name: /^Identifikasi Langsung/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Open-Meteo");
  expect(await state(page)).toMatchObject({ cameras: 0, reads: 0 });
}

function state(page: Page) {
  return page.evaluate(() => {
    const { cameras, reads, fresh, streams } = (window as unknown as LabWindow).lab;
    return { cameras, reads, fresh, active: streams.filter(stream => stream.active).length };
  });
}

function forecast(): WeatherData {
  const now = Date.now();
  return {
    validAt: Math.round(now / 3_600_000) * 3_600_000, receivedAt: now, fetchedAt: now,
    source: "Prakiraan NOAA GFS global via Open-Meteo", url: "https://open-meteo.com/en/docs/gfs-api",
    resolutionKm: 13, distanceKm: 5, total: 80, low: 80, mid: 0, high: 0, precipitation: 0,
    isDay: true, warnings: ["Simulasi cuaca untuk pengujian."],
  };
}

async function checkDialog(page: Page) {
  const { violations } = await new AxeBuilder({ page }).include("dialog")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.map(v => [v.id, v.nodes.map(n => [n.target, n.failureSummary])])).toEqual([]);
  expect(await page.locator("dialog, .panel, .panel-body").evaluateAll(elements =>
    elements.every(el => el.scrollWidth <= el.clientWidth + 1))).toBe(true);
}

test("Pages langsung · kamera ditolak, bisa coba lagi dan unggah dari galeri tanpa lokasi", async ({ page }) => {
  test.slow();
  const requests: string[] = [];
  page.on("request", request => {
    if (request.url().includes("/api/live-weather")) requests.push(request.url());
  });
  await setup(page, "dark", ["denied"], true);
  await button(page, "Izinkan kamera dan lokasi").click();
  await expect(notice(page)).toContainText("kamera ditolak");
  await button(page, "Coba lagi").click();
  await expect(notice(page)).toContainText("kamera ditolak");
  const picker = page.waitForEvent("filechooser");
  await button(page, "Pilih foto dari perangkat").click();
  await (await picker).setFiles("public/hero.webp");
  await expect(page.getByRole("img", { name: "Foto pilihan Anda" })).toBeVisible();
  await button(page, "Analisis foto").click();
  await expect(page.locator("#panel-title")).toHaveText("Cumulus", inference);
  expect(await state(page)).toMatchObject({ cameras: 2, reads: 0 });
  expect(requests).toEqual([]);
});

test("Pages langsung · izin lokasi, lokasi lama dan tidak akurat, bingkai gelap serta penghentian kamera", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", request => { if (request.method() === "POST") requests.push(request.url()); });
  await page.setViewportSize({ width: 320, height: 640 });
  await setup(page, "dark", ["denied", "fresh", "stale", "coarse", "fresh"]);
  await checkDialog(page);
  await button(page, "Izinkan kamera dan lokasi").click();
  await expect(notice(page)).toContainText("lokasi ditolak");
  expect((await state(page)).active).toBe(0);
  await button(page, "Coba lagi").click();
  await button(page, "Ambil foto").click();
  await expect(notice(page)).toContainText("lebih dari satu menit");
  await expect(button(page, "Analisis foto")).toHaveCount(0);
  await button(page, "Perbarui lokasi").click();
  await expect(notice(page)).toContainText("Akurasi lokasi");
  await expect(button(page, "Analisis foto")).toHaveCount(0);
  await button(page, "Perbarui lokasi").click();
  await expect(button(page, "Analisis foto")).toBeEnabled();
  expect(await state(page)).toEqual({ cameras: 2, reads: 5, active: 0, fresh: true });
  await checkDialog(page);
  await button(page, "Analisis foto").click();
  await expect(notice(page)).toContainText("terlalu gelap");
  expect(requests).toEqual([]);
  await button(page, "Ambil ulang").click();
  await expect(button(page, "Ambil foto")).toBeEnabled();
  expect((await state(page)).active).toBe(1);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(async () => (await state(page)).active).toBe(0);
});

test("Pages langsung · hasil ditahan, prakiraan gagal, lalu berhasil tanpa mengunggah foto", async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page, "hero", ["fresh", "fresh"]);
  const posts: string[] = [];
  page.on("request", request => { if (request.method() === "POST") posts.push(new URL(request.url()).pathname); });
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(weather, async route => {
    await gate;
    await route.fulfill({ status: 504, json: { error: "timeout" } });
  }, { times: 1 });
  await button(page, "Izinkan kamera dan lokasi").click();
  await button(page, "Ambil foto").click();
  await page.getByLabel("Arah bidik", { exact: true }).selectOption("overhead");
  await expect(button(page, "Analisis foto")).toBeEnabled();
  expect(await state(page)).toEqual({ cameras: 1, reads: 2, active: 0, fresh: true });
  const request = page.waitForRequest(weather, inference);
  await button(page, "Analisis foto").click();
  const data = (await request).postDataJSON();
  try {
    expect(data).toEqual({
      capturedAt: expect.any(Number),
      fix: { latitude: -5.4, longitude: 105.3, timestamp: expect.any(Number), accuracy: 17 },
    });
    await expect(page.getByRole("dialog")).not.toContainText(/Cumulus|Keyakinan visual|Hasil identifikasi/i);
    await expect(page.getByRole("dialog").getByRole("status")).toContainText(/cuaca|prakiraan/i);
  } finally {
    release();
  }
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(noWeather);
  await expect(dialog.getByRole("heading", { name: "Cumulus", exact: true })).toBeVisible();
  await expect(dialog).toContainText("Belum dapat memvalidasi");
  await page.route(weather, route => route.fulfill({ json: forecast() }));
  await button(page, "Coba periksa lagi").click();
  await expect(dialog.getByRole("heading", { name: "Mendukung", exact: true })).toBeVisible();
  await expect(dialog).not.toContainText(noWeather);
  await expect(dialog.getByRole("link")).toHaveAttribute("href", forecast().url);
  await dialog.getByText("Rincian prakiraan").click();
  await expect(dialog.getByText("Lapisan rendah")).toBeVisible();
  await checkDialog(page);
  expect(posts).toEqual(["/api/live-weather", "/api/live-weather"]);
  expect((await state(page)).reads).toBe(2);
});

test("Pages langsung · prakiraan sekitar pemotret tidak memvalidasi bidikan ke cakrawala", async ({ page }) => {
  test.setTimeout(240_000);
  await setup(page, "hero", ["fresh", "fresh"]);
  await page.route(weather, route => route.fulfill({ json: forecast() }));
  await button(page, "Izinkan kamera dan lokasi").click();
  await button(page, "Aktifkan panduan sudut").click();
  await expect(page.getByRole("dialog")).toContainText("Pilih arah setelah memotret");
  await button(page, "Ambil foto").click();
  const aim = page.getByLabel("Arah bidik", { exact: true });
  await expect(aim).toHaveValue("unknown");
  await aim.selectOption("horizon");
  await button(page, "Analisis foto").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Cumulus", exact: true })).toBeVisible(inference);
  await expect(dialog).toContainText("Belum dapat memvalidasi");
  await expect(dialog).toContainText("cakrawala");
  await expect(dialog).not.toContainText(noWeather);
});

test("Pages langsung · simulasi sensor kamera belakang, contoh jarak dan ambil ulang", async ({ page }) => {
  await setup(page, "dark", ["fresh", "fresh"]);
  const dialog = page.getByRole("dialog");
  await button(page, "Izinkan kamera dan lokasi").click();
  await expect(button(page, "Ambil foto")).toBeEnabled();
  await page.evaluate(() => {
    const camera = (window as unknown as LabWindow).lab.streams[0].getVideoTracks()[0];
    camera.getSettings = () => ({ facingMode: "environment" });
    const timer = setInterval(() => {
      if (camera.readyState === "ended") return clearInterval(timer);
      window.dispatchEvent(new DeviceOrientationEvent("deviceorientationabsolute", {
        absolute: true, alpha: 0, beta: 135, gamma: 0,
      }));
    }, 100);
  });
  await button(page, "Aktifkan panduan sudut").click();
  await expect(dialog).toContainText("45° dari cakrawala");
  await expect(dialog).toContainText("utara");
  await button(page, "Ambil foto").click();
  await dialog.getByText("Mengapa sudut penting?").click();
  await expect(dialog).toContainText("Tinggi sebenarnya belum diketahui");
  await expect(dialog).toContainText("jarak mendatarnya sekitar 1 km");
  await button(page, "Ambil ulang").click();
  await button(page, "Ambil foto").click();
  await expect(page.getByLabel("Arah bidik", { exact: true })).toHaveValue("unknown");
  await expect(dialog).not.toContainText("45° dari cakrawala");
});

// Opt-in integration test. Only the forecast is real. The photo and position
// are synthetic inputs, so this test can assess transport, never accuracy.
const production = process.env.LIVE_WEATHER_TEST === "production";
if (process.env.LIVE_WEATHER_TEST === "1" || production) {
  test("Pages langsung · koneksi GFS melalui IdentCloud dengan kamera simulasi", async ({ page, baseURL }) => {
    test.setTimeout(240_000);
    if (production) expect(new URL(baseURL!).origin).toBe("https://identcloud.my.id");
    else expect(new URL(baseURL!).hostname).toBe("127.0.0.1");
    await setup(page, "hero", ["fresh", "fresh"]);
    expect(new URL(page.url()).origin).toBe(new URL(baseURL!).origin);
    await button(page, "Izinkan kamera dan lokasi").click();
    await button(page, "Ambil foto").click();
    await page.getByLabel("Arah bidik", {exact: true}).selectOption("overhead");
    const reply = page.waitForResponse(weather, inference);
    await button(page, "Analisis foto").click();
    const response = await reply;
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toMatch(/no-store/);
    expect(response.headers()["cross-origin-resource-policy"]).toBe("same-origin");
    expect(response.headers()["cf-cache-status"]).not.toBe("HIT");
    expect(response.request().postDataJSON()).toEqual({
      capturedAt: expect.any(Number),
      fix: { latitude: -5.4, longitude: 105.3, timestamp: expect.any(Number), accuracy: 17 },
    });
    const data: WeatherData = await response.json();
    expect(Math.abs(data.validAt - response.request().postDataJSON().capturedAt)).toBeLessThanOrEqual(35 * 60_000);
    expect(Math.abs(data.fetchedAt - data.receivedAt)).toBeLessThanOrEqual(5 * 60_000);
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("link", {name: /GFS global via Open-Meteo/})).toBeVisible();
    await expect(dialog).not.toContainText(noWeather);
    const iso = (stamp: number) => new Date(stamp).toISOString();
    console.log("Uji koneksi GFS dengan lokasi simulasi", {
      validAt: iso(data.validAt), receivedAt: iso(data.receivedAt), fetchedAt: iso(data.fetchedAt),
    });
  });
}
