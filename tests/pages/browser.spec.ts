import { expect, test, type Request } from "@playwright/test";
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

test("Pages menyajikan sitemap, robots dan beranda kanonis tanpa kesalahan font", async ({ page, request }) => {
  const canonical = "https://identcloud.my.id/";
  const robots = await request.get("/robots.txt", {maxRedirects: 0});
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain("Sitemap: " + canonical + "sitemap.xml");
  const sitemap = await request.get("/sitemap.xml", {maxRedirects: 0});
  expect(sitemap.status()).toBe(200);
  expect(sitemap.headers()["content-type"]).toMatch(/^(application|text)\/xml/);
  const home = await page.goto("/");
  expect(home?.status()).toBe(200);
  const headers = home!.headers();
  expect(headers["permissions-policy"]).toBe("camera=(self), microphone=(), geolocation=(self)");
  expect(headers["referrer-policy"]).toBe("no-referrer");
  const policy = headers["content-security-policy"]?.split(/;\s*/);
  expect(policy).toEqual(expect.arrayContaining([
    "connect-src 'self'", "form-action 'self'", "frame-ancestors 'none'",
    "media-src 'self' blob:", "script-src 'self' 'wasm-unsafe-eval'",
  ]));
  expect(home?.headers()["x-robots-tag"] || "").not.toMatch(/noindex/i);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", canonical);
  const locations = await page.evaluate(xml => {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    return Array.from(doc.getElementsByTagNameNS("http://www.sitemaps.org/schemas/sitemap/0.9", "loc"),
      element => element.textContent?.trim());
  }, await sitemap.text());
  expect(locations).toContain(canonical);
  // Ask Chrome to load every subset, including those unused in the initial viewport.
  const loaded = await page.evaluate(async () => {
    const faces = Array.from(document.fonts).filter(f => f.family.includes("Plus Jakarta Sans"));
    return (await Promise.all(faces.map(f => f.load()))).length;
  });
  expect(loaded).toBeGreaterThan(0);
});

test("Pages memproses foto di browser dan memakai kembali model", async ({ page, baseURL }) => {
  const sent: string[] = [];
  const analytics = new Set<Request>();
  const chunks: string[] = [];
  const origin = new URL(baseURL!).origin;
  const site = origin === "https://www.identcloud.my.id" ? "https://identcloud.my.id" : origin;
  page.on("request", req => {
    // Cloudflare can insert a performance beacon. Only exempt the specific
    // script if Chrome confirms that CSP blocked it before transmission.
    if (req.method() === "GET" && req.resourceType() === "script" &&
        /^https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js\/v[\da-f]+$/.test(req.url())) {
      analytics.add(req);
    } else if (req.method() !== "GET" ||
        (/^https?:/.test(req.url()) && new URL(req.url()).origin !== site &&
          !(req.isNavigationRequest() && req.url() === origin + "/"))) {
      sent.push(req.url());
    }
    if (req.url().endsWith(".bin")) chunks.push(req.url());
  });
  page.on("requestfailed", req => {
    if (req.failure()?.errorText === "csp") analytics.delete(req);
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
  expect(analytics.size).toBe(0);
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
