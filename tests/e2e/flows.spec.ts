import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import path from "node:path";

const photo = path.resolve("public/hero.webp");

async function checkAccess(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.map(v => [v.id, v.nodes.map(n => [n.target, n.failureSummary])])).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/", {waitUntil: "load"});
});

test("Kamera sintetis menghasilkan pratinjau dan berhenti sesudah foto diambil", async ({ page }) => {
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 480;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#409bd1";
      const media = canvas.captureStream(10);
      const timer = setInterval(() => {
        if (!media.active) clearInterval(timer);
        else ctx.fillRect(0, 0, 640, 480);
      }, 100);
      return media;
    };
  });
  await page.getByRole("button", { name: "Buka kamera" }).click();
  await expect(page.locator("video")).toBeVisible();
  const stream = await page.locator("video").evaluateHandle(v => (v as HTMLVideoElement).srcObject as MediaStream);
  await page.getByRole("button", { name: "Ambil foto" }).click();
  await expect(page.getByRole("button", { name: "Analisis foto" })).toBeEnabled();
  await expect.poll(() => stream.evaluate(s => s.active)).toBe(false);
});

test("Izin kamera ditolak, pemilih foto tetap tersedia", async ({ page }) => {
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("Denied", "NotAllowedError"); };
  });
  await page.getByRole("button", { name: "Buka kamera" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("ditolak");
  await expect(page.getByRole("button", { name: "Pilih foto dari perangkat" })).toBeEnabled();
});

test("Pemilih berkas, pratinjau privat, analisis ONNX, detail, dan kembali", async ({ page }) => {
  const posts: string[] = [];
  page.on("request", req => { if (req.method() === "POST") posts.push(req.url()); });
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Unggah foto" }).click();
  await (await chooser).setFiles(photo);
  await expect(page.getByRole("img", { name: "Foto pilihan Anda" })).toBeVisible();
  expect(posts).toHaveLength(0);
  const response = page.waitForResponse("**/api/analyze");
  await page.getByRole("button", { name: "Analisis foto" }).click();
  const result = await response;
  expect(result.status()).toBe(200);
  expect(result.headers()["cache-control"]).toContain("no-store");
  await expect(page.getByRole("dialog")).toContainText("Perkiraan genus");
  await expect(page.getByRole("dialog")).not.toContainText("Mode demo");
  expect(posts).toHaveLength(1);
  await page.getByRole("button", { name: "Tentang Cumulus" }).click();
  await page.getByRole("button", { name: "Kembali ke hasil" }).click();
  await expect(page.getByRole("heading", { name: "Cumulus", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("Filter dan contoh katalog membuka pratinjau dan analisis", async ({ page }) => {
  await expect(page.locator(".entry")).toHaveCount(10);
  await page.getByRole("button", { name: "Vertikal", exact: true }).click();
  await expect(page.locator(".entry")).toHaveCount(2);
  await page.locator(".entry").filter({hasText:"Cumulus"}).first().click();
  await page.getByRole("button", {name: "Coba foto ini"}).click();
  const response = page.waitForResponse("**/api/analyze");
  await page.getByRole("button", { name: "Analisis foto" }).click();
  expect((await response).status()).toBe(200);
  await expect(page.getByRole("button", { name: "Pilih foto lain" })).toBeVisible();
});

test("Tolak format salah, foto kosong dan foto lebih dari 8 MiB", async ({ page }) => {
  const input = page.locator("input[type=file]");
  for (const [mimeType, size, text] of [
    ["image/svg+xml", 10, "Format"], ["image/png", 0, "kosong"], ["image/jpeg", 8 * 1024 ** 2 + 1, "melebihi"],
  ] as const) {
    await input.setInputFiles({name:"uji", mimeType, buffer:Buffer.alloc(size)});
    await expect(page.getByRole("dialog").getByRole("alert")).toContainText(text);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});

test("Seret foto, tampilkan kegagalan jaringan, lalu coba lagi", async ({ page }) => {
  await page.route("**/api/analyze", route => route.abort(), {times:1});
  const dataTransfer = await page.evaluateHandle(async () => {
    const data = new DataTransfer();
    const blob = await (await fetch("/hero.webp")).blob();
    data.items.add(new File([blob], "langit.webp", { type: blob.type }));
    return data;
  });
  await page.locator("#identifikasi").dispatchEvent("drop", { dataTransfer });
  await page.getByRole("button", {name: "Analisis foto"}).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("terhubung");
  await page.getByRole("button", {name: "Coba lagi"}).click();
  await expect(page.getByRole("button", {name: "Tentang Cumulus"})).toBeVisible({timeout:18000});
});

test("Aksesibilitas halaman dan panduan", async ({page}) => {
  await checkAccess(page);
  await page.getByRole("button", {name:"Panduan foto"}).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await checkAccess(page);
});

test("Navigasi papan ketik dan enam lebar layar", async ({page}) => {
  await page.locator(".skip").waitFor({state:"attached"});
  await page.keyboard.press("Tab");
  await expect(page.locator(".skip")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#unggah")).toBeFocused();
  for (const width of [320, 390, 600, 768, 1024, 1440]) {
    await page.setViewportSize({width, height:800});
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("button", { name:"Buka kamera" }).scrollIntoViewIfNeeded();
    await expect(page.getByRole("button", { name:"Buka kamera" })).toBeInViewport({ratio:0.95});
  }
  await page.setViewportSize({width:390,height:844});
  await page.getByRole("button", { name:"Buka menu" }).click();
  await page.getByRole("link", { name:"Katalog awan" }).click();
  await expect(page).toHaveURL(/#katalog$/);
  await checkAccess(page);
});
