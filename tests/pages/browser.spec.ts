import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

test.beforeEach(async ({page, baseURL}) => {
  if (process.env.PAGES_TEST_URL) return;
  // Vite preview does not read Cloudflare's _headers file.
  const headers = Object.fromEntries(readFileSync("dist/_headers", "utf8").split("\n/")
    [0].split("\n").slice(1).map(line => {
      const i = line.indexOf(":");
      return [line.slice(0,i).trim(), line.slice(i+1).trim()];
    }));
  await page.route(baseURL + "/", async route => {
    const response = await route.fetch();
    await route.fulfill({response, headers:{...response.headers(), ...headers}});
  });
});

test("Pages memproses foto di browser dan memakai kembali model", async ({ page, baseURL }) => {
  const sent: string[] = [];
  const chunks: string[] = [];
  page.on("request", req => {
    if (req.method() !== "GET" || (/^https?:/.test(req.url()) && new URL(req.url()).origin !== new URL(baseURL!).origin)) sent.push(req.url());
    if (req.url().endsWith(".bin")) chunks.push(req.url());
  });
  await page.goto("/");
  await page.setViewportSize({width: 390, height: 844});
  const input = page.locator("input[type=file]");
  for (const [path, expected] of [["clouds/cirrus.webp","Cirrus"],["hero.webp","Cumulus"]]) {
    await input.setInputFiles("public/" + path);
    await expect(page.getByRole("dialog")).toContainText("tetap di perangkat");
    await page.getByRole("button", {name:"Analisis foto"}).click();
    await expect(page.locator("#panel-title")).toHaveText(expected, {timeout:190000});
    await page.keyboard.press("Escape");
  }
  expect(chunks).toHaveLength(5);
  expect(sent).toEqual([]);
});

test("Pages dapat mengulang pemuatan model setelah koneksi gagal", async ({ page }) => {
  await page.goto("/");
  await page.route("**/models/head.json", route => route.abort(), {times:1});
  await page.locator("input[type=file]").setInputFiles("public/hero.webp");
  await page.getByRole("button", {name:"Analisis foto"}).click();
  await expect(page.getByRole("alert")).toContainText("Periksa koneksi");
  await page.getByRole("button", {name:"Coba lagi"}).click();
  await expect(page.locator("#panel-title")).toHaveText("Cumulus", {timeout:190000});
});
