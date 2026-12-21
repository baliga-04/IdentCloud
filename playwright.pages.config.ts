import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

const remote = process.env.PAGES_TEST_URL;
const url = remote || "http://127.0.0.1:4210";
export default defineConfig({
  ...base,
  timeout: 240000,
  testDir: "./tests",
  testMatch: ["**/pages/*.spec.ts", "**/e2e/flows.spec.ts", "**/e2e/upload.spec.ts", "**/e2e/live.spec.ts"],
  grep: /Pages|Kamera sintetis|Izin kamera|Tolak format|Aksesibilitas|Navigasi papan|Menu ponsel|Kredit foto|Semua filter/,
  use: { ...base.use, baseURL: url },
  webServer: remote ? undefined : {
    command: "npx vite preview --host 127.0.0.1 --port 4210 --strictPort",
    url, reuseExistingServer: true,
  }
});
