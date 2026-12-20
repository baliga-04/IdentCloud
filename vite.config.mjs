import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  resolve: { alias: { "@": resolve("."), "next/image": resolve("pages-static/Image.tsx") } },
  define: { "process.env.NEXT_PUBLIC_BROWSER_INFERENCE": JSON.stringify("1") },
});
