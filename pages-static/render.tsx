import { readFile, writeFile } from "node:fs/promises";
import { renderToString } from "react-dom/server";
import Home from "../app/page";

async function prerender() {
  const file = "dist/index.html";
  const html = await readFile(file, "utf8");
  const markup = renderToString(<Home />);
  const root = '<div id="root"></div>';
  if (!html.includes(root) || !markup.includes("<h1")) throw Error("Missing homepage");
  await writeFile(file, html.replace(root, () => '<div id="root">' + markup + '</div>'));
}
void prerender();
