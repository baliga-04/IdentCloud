import { expect, test } from "@playwright/test";

test("IdentCloud memakai server sendiri secara bawaan dan mengatur ulang persetujuan", async ({page}) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/IdentCloud/);
  await page.waitForLoadState("networkidle");
  // Only the UI visibility flag is simulated. No external provider is called.
  await page.evaluate(() => { document.body.dataset.roboflow = "yes"; });
  const local = page.getByRole("button", {name:"Analisis foto"});
  const consent = page.getByRole("checkbox", {name:/Roboflow/i});
  const calls: Array<string|undefined> = [];
  await page.route("**/api/analyze", async route => {
    calls.push(route.request().headers()["x-identcloud-provider"]);
    await route.fulfill({json:{mode: calls.at(-1) || "local",status:"identified",name:"Cirrus",message:"Uji",alternatives:[]}});
  });
  await page.locator("input[type=file]").setInputFiles("public/clouds/cirrus.webp");
  await expect(consent).not.toBeChecked();
  await local.click();
  await expect(page.getByRole("heading",{name:"Cirrus",exact:true})).toBeVisible();
  expect(calls).toEqual([undefined]);
  await page.locator("input[type=file]").setInputFiles("public/hero.webp");
  await consent.check();
  await page.getByRole("button", {name:"Analisis via Roboflow"}).click();
  await expect(page.getByRole("heading",{name:"Cirrus",exact:true})).toBeVisible();
  expect(calls).toEqual([undefined,"roboflow"]);
  await page.locator("input[type=file]").setInputFiles("public/clouds/cumulus.webp");
  await expect(consent).not.toBeChecked();
  await expect(local).toBeEnabled();
});

test("Mode ketat menyaring foto yang skornya sedang tanpa memanggil Roboflow", async ({page}) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.locator("input[type=file]").setInputFiles("public/clouds/altocumulus.webp");
  await page.getByRole("checkbox",{name:/Mode ketat/}).check();
  const sent = page.waitForRequest("**/api/analyze");
  await page.getByRole("button",{name:"Analisis foto"}).click();
  const req = await sent;
  expect(req.headers()["x-identcloud-mode"]).toEqual("strict");
  expect(req.headers()["x-identcloud-provider"]).toBeUndefined();
  await expect(page.getByRole("dialog")).toContainText("Hasil belum meyakinkan");
  await expect(page.getByRole("dialog")).toContainText("Kandidat untuk dibandingkan");
});

test("Perbandingan mengikuti dua kandidat dan bisa kembali ke foto yang sama", async ({page}) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.route("**/api/analyze", route => route.fulfill({json:{
    mode:"local", status:"uncertain", alternatives:["Cumulonimbus","Cumulus"], message:"Uji perbandingan"
  }}));
  await page.locator("input[type=file]").setInputFiles("public/hero.webp");
  await page.getByRole("checkbox",{name:/Mode ketat/}).check();
  await page.getByRole("button",{name:"Analisis foto"}).click();
  const dialog=page.getByRole("dialog");
  await expect(dialog).toContainText("Cumulonimbus atau Cumulus?");
  await expect(dialog).not.toContainText("Cirrocumulus");
  const preview=await dialog.locator(".preview").getAttribute("src");
  await page.getByRole("button",{name:"Kembali ke foto"}).click();
  await expect(dialog.locator(".preview")).toHaveAttribute("src",preview!);
  await expect(page.getByRole("checkbox",{name:/Mode ketat/})).not.toBeChecked();
  await expect(page.getByRole("button",{name:"Analisis foto"})).toBeEnabled();
});
