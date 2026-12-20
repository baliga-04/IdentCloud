import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  // Keep even small font subsets on the same origin allowed by the site CSP.
  build: { assetsInlineLimit: path => /\.woff2?$/i.test(path) ? false : undefined },
  resolve: { alias: { "@": resolve("."), "next/image": resolve("pages-static/Image.tsx") } },
  define: { "process.env.NEXT_PUBLIC_BROWSER_INFERENCE": JSON.stringify("1") },
});
