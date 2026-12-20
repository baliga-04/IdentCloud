import { readFile, readdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { renderToString } from "react-dom/server";
import { isOfflineAsset } from "../lib/offline";

const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");

async function prerender() {
  process.env.NEXT_PUBLIC_BROWSER_INFERENCE = "1";
  const { default: Home } = await import("../app/page");
  const file = "dist/index.html";
  const html = await readFile(file, "utf8");
  const markup = renderToString(<Home />);
  const root = '<div id="root"></div>';
  if (!html.includes(root) || !markup.includes("<h1")) throw Error("Missing homepage");
  const shell = html.replace(root, () => '<div id="root">' + markup + '</div>');
  await writeFile(file, shell);

  // Bundle the original HTML so CDN-injected scripts never enter the offline page.
  const files = [];
  let bytes = Buffer.byteLength(shell);
  for (const path of (await readdir("dist", { recursive: true })).sort()) {
    const url = "/" + path.replaceAll("\\", "/");
    if (!isOfflineAsset(url)) continue;
    const content = await readFile("dist" + url);
    files.push({ url, size: content.length, hash: sha256(content) });
    bytes += content.length;
  }
  const version = sha256(JSON.stringify({ shell, files, worker: sha256(await readFile("dist/sw.js")) }));
  await writeFile("dist/offline.json", JSON.stringify({ version, shell, files, bytes }));
}
void prerender();
