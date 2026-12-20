import { expect, test } from "@playwright/test";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { catalog } from "../../lib/catalog";

const fixtures = process.env.IDENTCLOUD_TEST_DIR;

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
});

for (const genus of ["Cirrus", "Cumulonimbus"]) {
  test("Pemilih berkas memproses foto independen " + genus, async ({ page }) => {
    test.skip(!fixtures, "Atur IDENTCLOUD_TEST_DIR ke folder test Howard-Cloud-X.");
    const dir = path.join(fixtures!, genus);
    const file = readdirSync(dir).filter(f => /\.(jpe?g|webp|png)$/i.test(f)).sort()
      .map(f => path.join(dir, f)).find(f => statSync(f).size <= 8 * 1024 ** 2);
    if (!file) throw new Error("Foto uji tidak tersedia untuk kelompok " + genus);
    await page.setViewportSize({width: genus === "Cirrus" ? 375 : 1280, height: 800});
    const uploads: string[] = [];
    page.on("request", req => {
      if (req.method() === "POST" && req.url().endsWith("/api/analyze")) uploads.push(req.url());
    });
    const picker = page.waitForEvent("filechooser");
    await page.locator("#unggah").click();
    await (await picker).setFiles(file);
    const dialog = page.getByRole("dialog");
    const analyze = dialog.getByRole("button", {name: "Analisis foto"});
    await expect(analyze).toBeEnabled();
    await expect(dialog.locator("img.preview")).toHaveAttribute("src", /^blob:/);
    expect(uploads).toHaveLength(0);
    const response = page.waitForResponse("**/api/analyze");
    await analyze.click();
    const result = await response;
    expect(result.status()).toBe(200);
    expect(uploads).toHaveLength(1);
    await expect(dialog.getByRole("button", {name: "Pilih foto lain"})).toBeVisible();
    await expect(dialog).not.toContainText(/Mode demo|Contoh dari katalog|Foto katalog ini/);
    const heading = dialog.locator("h2").first();
    await expect(heading).toBeFocused();
    await expect(heading).not.toHaveText("Pratinjau foto");
    console.log("Label " + genus + " · " + path.basename(file) + " · hasil " + await heading.innerText());
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  });
}

test("Menu ponsel, panduan, cara kerja, dan fokus modal", async ({page}) => {
  await page.setViewportSize({width: 390, height: 780});
  const menu = page.getByRole("button", { name:"Buka menu" });
  await menu.click();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  for (const topic of ["Panduan foto", "Cara kerja"]) {
    await menu.click();
    await page.getByRole("navigation").getByRole("button", {name:topic}).click();
    const modal = page.getByRole("dialog", {name:topic});
    await expect(modal).toBeVisible();
    await expect(modal.getByRole("button", {name:"Tutup", exact:true})).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(modal.locator(":focus")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect.soft(menu).toBeFocused({timeout:1500});
  }
});

test("Kredit foto tersedia untuk seluruh genus", async ({page}) => {
  await page.getByRole("link", {name:/kredit foto/i}).click();
  await expect(page).toHaveURL(/\/credits\.txt$/);
  for (const cloud of catalog) await expect(page.locator("body")).toContainText(cloud.name);
});

test("Semua filter sesuai isi katalog, detail tetap terbaca setelah perubahan ukuran", async ({page}) => {
  const filters = page.locator(".filters");
  for (const value of ["Tinggi", "Menengah", "Rendah", "Vertikal", "Semua"]) {
    const chip = filters.getByRole("button", {name:value, exact:true});
    await chip.click();
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    const expected = catalog.filter(c => value === "Semua" || c.level === value).map(c => c.name);
    await expect(page.locator(".entry-name")).toHaveText(expected);
  }
  const trigger = page.locator(".entry").filter({hasText:"Cumulonimbus"}).first();
  await trigger.focus();
  await page.keyboard.press("Enter");
  const modal = page.getByRole("dialog", {name:"Cumulonimbus"});
  await expect(modal).toBeVisible();
  for (const width of [320, 768, 1366]) {
    await page.setViewportSize({width, height:650});
    await expect.poll(() => modal.evaluate(d => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(1);
    await expect(page.locator(".entry-name")).toHaveCount(catalog.length);
  }
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});
