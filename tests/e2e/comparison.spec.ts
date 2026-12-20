import { expect, test } from "@playwright/test";

test("Seret satu foto, ganti foto, lalu lihat foto baru", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const transfer = await page.evaluateHandle(async () => {
    const blob = await (await fetch("/hero.webp")).blob();
    const data = new DataTransfer();
    data.items.add(new File([blob], "langit.webp", { type: "image/webp" }));
    return data;
  });
  await page.locator(".hero").dispatchEvent("dragover", { dataTransfer: transfer });
  await expect(page.locator(".drop")).toBeVisible();
  await page.locator(".hero").dispatchEvent("drop", { dataTransfer: transfer });
  await expect(page.getByRole("button", { name: "Analisis foto" })).toBeEnabled();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Ganti foto" }).click();
  await (await chooser).setFiles("public/clouds/cumulus.webp");
  await expect(page.getByRole("button", {name: "Analisis foto"})).toBeEnabled();
  await expect(page.locator(".preview")).toHaveJSProperty("naturalWidth", 1200);
  await transfer.dispose();
});

test("Label katalog tetap terlihat ketika hasil model berbeda", async ({ page }) => {
  await page.goto("/");
  await page.locator(".entry").filter({hasText: "Cirrus"}).first().click();
  await page.getByRole("button", {name: "Coba foto ini"}).click();
  await expect(page.getByRole("dialog")).toContainText("Contoh dari katalog · Cirrus");
  await page.route("**/api/analyze", route => route.fulfill({json: {
    status: "identified", mode: "local", name: "Cirrostratus", alternatives: [], message: "Contoh uji."
  }}));
  await page.getByRole("button", {name:"Analisis foto"}).click();
  await expect(page.getByRole("heading", {name:"Cirrostratus"})).toBeVisible();
  await page.getByRole("button", {name:"Lihat ciri Cirrus"}).click();
  await expect(page.getByRole("heading", {name:"Cirrus",exact:true})).toBeVisible();
});
