import { expect, test, type Page } from "@playwright/test";

async function openOffline(page: Page) {
  await page.getByRole("button", { name: "Mode offline", exact: true }).click();
  return page.getByRole("dialog", { name: "Mode offline" });
}

test("Pages menyiapkan paket atas permintaan, lalu membuka katalog dan menganalisis foto tanpa jaringan", async ({ page, context }) => {
  const models: string[] = [];
  page.on("request", request => {
    if (/\/(?:models|ort)\//.test(request.url())) models.push(request.url());
  });
  await page.goto("/");
  const dialog = await openOffline(page);
  const download = dialog.getByRole("button", { name: "Unduh paket offline" });
  await expect(download).toBeVisible();
  await expect(dialog).toContainText("MB");
  expect(models).toEqual([]);
  await download.click();
  await expect(dialog).toContainText("Siap digunakan offline", { timeout: 180000 });
  expect(models.filter(url => url.endsWith(".bin"))).toHaveLength(5);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  // Eliminate HTTP cache hits and create a fresh JS environment.
  const offline = await context.newPage();
  await page.close();
  await offline.route("**/*", route => route.continue());
  await context.setOffline(true);
  const home = await offline.goto("/");
  expect(home?.fromServiceWorker()).toBe(true);
  await offline.reload();
  await offline.getByRole("button", { name: "Kenali Cumulus" }).click();
  await expect(offline.locator(".detail-photo")).toBeVisible();
  await expect.poll(() => offline.locator(".detail-photo").evaluate(node => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await offline.keyboard.press("Escape");
  await offline.locator("input[type=file]").setInputFiles("public/hero.webp");
  await offline.getByRole("button", { name: "Analisis foto" }).click();
  await expect(offline.locator("#panel-title")).toHaveText("Cumulus", { timeout: 90000 });
  await offline.keyboard.press("Escape");

  const saved = await openOffline(offline);
  await expect(saved).toContainText("Siap digunakan offline");
  await offline.evaluate(async () => {
    localStorage.setItem("identcloud.journal.v1", "[]");
    await caches.open("other-cache");
  });
  await saved.getByRole("button", { name: "Hapus paket offline" }).click();
  await expect(saved).toContainText("Paket offline dihapus");
  expect(await offline.evaluate(() => localStorage.getItem("identcloud.journal.v1"))).toBe("[]");
  expect(await offline.evaluate(() => caches.keys())).toEqual(["other-cache"]);
});

test("Pages membatalkan paket dan menolak berkas yang rusak tanpa menyisakan unduhan", async ({ page }) => {
  await page.goto("/");
  const dialog = await openOffline(page);
  const download = dialog.getByRole("button", { name: "Unduh paket offline" });
  let resume: () => void;
  const pending = new Promise<void>(resolve => { resume = resolve; });
  await page.route("**/models/*/0.bin", async route => {
    await pending;
    await route.abort();
  }, { times: 1 });
  const paused = page.waitForRequest("**/models/*/0.bin");
  await download.click();
  await paused;
  await expect(dialog.getByRole("progressbar")).toBeVisible();
  await dialog.getByRole("button", { name: "Batalkan unduhan" }).click();
  resume!();
  await expect(dialog).toContainText("Unduhan dibatalkan");
  expect(await page.evaluate(() => caches.keys())).toEqual([]);
  await page.route("**/models/*/0.bin", route => route.fulfill({ body: "corrupt" }), { times: 1 });
  await download.click();
  await expect(dialog.getByRole("alert")).toContainText("Unduhan gagal", { timeout: 30000 });
  await expect(download).toBeVisible();
  expect(await page.evaluate(() => caches.keys())).toEqual([]);
});

test("Pages tetap memakai versi lama bila pembaruan gagal dan beralih setelah berhasil", async ({ page, context }) => {
  // Only the isolated Playwright browser sees the substituted manifest and damaged file.
  const approvedHost = process.env.LIVE_WEATHER_TEST === "production" &&
    new URL(process.env.PAGES_TEST_URL ?? "http://localhost").origin === "https://identcloud.my.id";
  test.skip(!!process.env.PAGES_TEST_URL && !approvedHost, "Simulasi pergantian rilis dibatasi ke server lokal atau uji produksi IdentCloud");
  await page.goto("/");
  const dialog = await openOffline(page);
  await dialog.getByRole("button", { name: "Unduh paket offline" }).click();
  await expect(dialog).toContainText("Siap digunakan offline", { timeout: 90000 });
  await page.keyboard.press("Escape");
  const original = await page.evaluate(() => caches.keys());

  // A failed release must never replace even the original HTML.
  await page.route("**/offline.json", async route => {
    const response = await route.fetch();
    const json = await response.json();
    json.version = "a".repeat(64);
    json.shell = json.shell.replace("<html ", '<html data-release="baru" ');
    await route.fulfill({ response, json });
  });
  await context.route("**/apache-2.0.txt", async route => {
    const response = await route.fetch();
    const body = await response.body();
    body[0] ^= 1; // Same byte count, different digest.
    await route.fulfill({ response, body });
  }, { times: 1 });
  await openOffline(page);
  const update = dialog.getByRole("button", { name: "Perbarui paket" });
  await update.click();
  await expect(dialog.getByRole("alert")).toContainText("Unduhan gagal");
  expect(await page.evaluate(() => caches.keys())).toEqual(original);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("html")).not.toHaveAttribute("data-release", "baru");
  await context.setOffline(false);
  await openOffline(page);
  await update.click();
  await expect(dialog).toContainText("Siap digunakan offline", { timeout: 90000 });
  const updated = await page.evaluate(() => caches.keys());
  expect(updated).toHaveLength(original.length);
  expect(updated).not.toEqual(original);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-release", "baru");
});
