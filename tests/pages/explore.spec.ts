import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { catalog } from "../../lib/catalog";

test.use({ viewport: { width: 390, height: 844 }, timezoneId: "Asia/Jakarta" });
test.beforeEach(async ({page}) => {
  page.setDefaultTimeout(15000);
  await page.goto("/", {waitUntil:"load",timeout:60000});
});

const button = (page: Page, name: string) => page.getByRole("button", {name, exact:true});
async function checkPanel(page: Page) {
  const {violations} = await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
  expect(violations.map(v => [v.id,v.nodes.map(n => [n.target,n.failureSummary])])).toEqual([]);
  const overflow = await page.locator("dialog[open] .panel-body").evaluateAll(nodes =>
    nodes.filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.className));
  expect(overflow).toEqual([]);
}

test("Pages membandingkan foto, memperbesar, menguji pasangan dan mengulang lima soal", async ({page}) => {
  await button(page,"Bandingkan awan").click();
  const picker = page.getByLabel("Pilih foto pembanding");
  await picker.setInputFiles({name:"contoh.txt",mimeType:"text/plain",buffer:Buffer.from("invalid")});
  await expect(page.getByRole("alert")).toContainText("8 MB");
  await picker.setInputFiles("public/clouds/cirrus.webp");
  await button(page,"Perbesar Foto Anda").click();
  await expect(page.locator("#zoom-title")).toHaveText("Foto Anda");
  await page.keyboard.press("Escape");
  await button(page,"Lepas foto").click();
  await page.getByLabel("Awan kiri").selectOption("Altostratus");
  await page.getByLabel("Awan kanan").selectOption("Cumulus");
  await page.getByLabel("Pasangan contoh").selectOption("1");
  await expect(page.getByLabel("Awan kiri")).toHaveValue("Cumulonimbus");
  await expect(page.getByLabel("Awan kanan")).toHaveValue("Cirrocumulus");
  await expect(page.locator(".compare-columns li")).toHaveCount(6);
  await button(page,"Perbesar Cirrocumulus").click();
  await page.keyboard.press("Escape");
  await button(page,"Belum yakin").click();
  await expect(page.getByRole("dialog")).toContainText("Biarkan identifikasi terbuka");
  await page.setViewportSize({width:320,height:640});
  await checkPanel(page);
  await button(page,"Mulai kuis").click();
  for (let i=0;i<5;i++) {
    const options = page.locator(".quiz-choices button");
    await expect(options).toHaveCount(4);
    const image = page.locator(".quiz-image");
    const genus = (await image.getAttribute("src"))!.split("/").at(-1)!.split(".")[0];
    const correct = catalog.find(c => c.name.toLowerCase() === genus)!;
    await expect.poll(() => image.evaluate(el => (el as HTMLImageElement).naturalWidth), {timeout:15000}).toBeGreaterThan(0);
    if (i === 1) {
      await page.locator(".quiz-help summary").click();
      await expect(page.locator(".quiz-clues li")).toHaveText(correct.features);
    }
    const choices = await options.allTextContents();
    const chosen = i ? correct.name : choices.find(name => name !== correct.name)!;
    await button(page,chosen).click();
    await expect(page.locator(".quiz-feedback")).toContainText(correct.name);
    await expect(page.locator(".quiz-choices button:disabled")).toHaveCount(4);
    if (!i) {
      await checkPanel(page);
      await page.locator(".quiz-feedback button").click();
      await expect(page.getByLabel("Awan kiri")).toHaveValue(correct.name);
      await page.keyboard.press("Escape");
    }
    await button(page,i === 4 ? "Lihat hasil" : "Soal berikutnya").click();
  }
  await expect(page.locator(".quiz-score")).toContainText("4 dari 5");
  await expect(page.locator(".quiz-review")).toContainText("Cumulonimbus");
  await expect(page.locator(".quiz-review")).toContainText("Cirrocumulus");
  await button(page,"Main lagi").click();
  await expect(page.locator(".quiz-count")).toContainText("Soal 1 dari 5");
  await page.keyboard.press("Escape");
  await page.locator(".entry").first().click();
  await button(page,"Bandingkan").click();
  await expect(page.getByLabel("Awan kiri")).toHaveValue(catalog[0].name);
});

async function jsonDownload(page: Page, name: string) {
  const download = page.waitForEvent("download");
  await button(page,name).click();
  return JSON.parse(await readFile(await (await download).path(),"utf8"));
}

test("Pages foto utuh, pilihan area, multi-awan, koreksi, tautan cuaca dan privasi jurnal", async ({page,context}) => {
  await context.setGeolocation({latitude:-5.3971,longitude:105.2668});
  await context.grantPermissions(["geolocation"], {origin:new URL(page.url()).origin});
  const transferred: string[] = [];
  page.on("request",r => { if (r.method() !== "GET") transferred.push(r.url()); });
  await page.locator("input[type=file]").setInputFiles("public/clouds/cirrus.webp");
  await button(page,"Analisis foto").click();
  await expect(page.locator("#panel-title")).toHaveText("Cirrus",{timeout:180000});
  await button(page,"Bandingkan genus").click();
  await expect(page.getByLabel("Awan kiri")).toHaveValue("Cirrus");
  await expect(page.locator(".compare-user img")).toBeVisible();
  await page.keyboard.press("Escape");
  await button(page,"Kembali ke foto").click();
  await button(page,"Pilih area").click();
  const frame = page.locator(".region-image [data-index='0']");
  const before = await frame.boundingBox();
  await frame.press("ArrowRight");
  expect((await frame.boundingBox())!.x).toBeGreaterThan(before!.x);
  await frame.press("Shift+ArrowUp");
  expect((await frame.boundingBox())!.height).toBeLessThan(before!.height);
  await page.setViewportSize({width:844,height:390});
  await expect(frame).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  await button(page,"Analisis area").click();
  await expect(button(page,"Lihat hasil foto utuh")).toBeVisible({timeout:30000});
  await button(page,"Lihat hasil foto utuh").click();
  await expect(page.locator("#panel-title")).toHaveText("Cirrus");
  await button(page,"Kembali ke hasil area").click();
  await button(page,"Kembali ke foto").click();
  await button(page,"Multi-awan").click();
  await page.getByLabel(/Mode ketat/).check();
  await checkPanel(page);
  await button(page,"Analisis 4 area").click();
  const results = page.locator(".region-results [role=group] button");
  await expect(results).toHaveCount(4,{timeout:75000});
  await results.nth(1).click();
  await expect(results.nth(1)).toHaveAttribute("aria-pressed","true");
  await expect(page.getByRole("dialog")).toContainText("Mode ketat");
  await button(page,"Simpan ke jurnal").click();
  await page.getByLabel(/Simpan foto kecil/).check();
  await page.locator("input[name=at]").fill("2026-12-21T16:00");
  await page.locator("textarea").fill("Catatan uji lokal");
  await page.getByLabel("Lintang").fill("91");
  await button(page,"Simpan pengamatan").click();
  await expect(page.getByRole("alert")).toContainText("lintang");
  await button(page,"Gunakan lokasi saat ini").click();
  await expect(page.getByLabel("Lintang")).toHaveValue(/-5\.3971/);
  await page.locator("input[value=Cirrus]").check();
  await page.locator("input[value=Cumulus]").check();
  await checkPanel(page);
  await button(page,"Simpan pengamatan").click();
  await expect(page.getByText("Pengamatan tersimpan.")).toBeVisible();
  await page.reload();
  await button(page,"Jurnal awan").click();
  await expect(page.locator(".journal-notes")).toHaveText("Catatan uji lokal");
  await expect(page.getByRole("dialog")).toContainText("Area 2");
  await button(page,"Ubah atau koreksi").click();
  await page.locator("textarea").fill("Catatan pribadi");
  await button(page,"Simpan perubahan").click();
  for (const layer of ["cloud","rain","wind"]) {
    await page.getByLabel("Lapisan peta").selectOption(layer);
    const link = new URL((await page.getByRole("link",{name:"Buka peta"}).getAttribute("href"))!);
    expect(link.origin + link.pathname).toBe("https://baliga-04.github.io/website/");
    expect(Object.fromEntries(new URLSearchParams(link.hash.slice(1)))).toEqual({
      lat:"-5.3971",lon:"105.2668",at:"2026-12-21T09:00:00.000Z",layer
    });
  }
  await button(page,"Bandingkan genus").click();
  await expect(page.locator(".compare-user img")).toBeVisible();
  await page.keyboard.press("Escape");
  await button(page,"Ekspor JSON").click();
  const journal = await jsonDownload(page,"Unduh jurnal pribadi");
  expect(journal.entries[0]).toMatchObject({notes:"Catatan pribadi",location:{lat:-5.3971,lon:105.2668}});
  expect(journal.entries[0].correction).toHaveLength(2);
  const data = await jsonDownload(page,"Unduh koreksi tanpa foto");
  expect(Object.keys(data.corrections[0]).sort()).toEqual(["analysis","correction"]);
  await page.locator("input[name=export-photo]").check();
  const shared = await jsonDownload(page,"Unduh koreksi dengan foto");
  expect(shared.corrections[0].thumbnail).toMatch(/^data:image\/jpeg;base64,/);
  expect(JSON.stringify(shared)).not.toMatch(/Catatan pribadi|2026-12-21|105\.2668/);
  await button(page,"Kembali ke jurnal").click();
  page.once("dialog",dialog => dialog.dismiss());
  await button(page,"Hapus").click();
  await expect(page.locator(".journal-notes")).toHaveText("Catatan pribadi");
  page.once("dialog",dialog => dialog.accept());
  await button(page,"Hapus semua").click();
  await expect(page.getByRole("dialog")).toContainText("Belum ada pengamatan");
  expect(transferred).toEqual([]);
});
