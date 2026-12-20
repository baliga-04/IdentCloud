import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3210",
    channel: "chrome",
    reducedMotion: "reduce",
    // Do not request the developer's physical camera.
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
  },
  webServer: {
    command: "npm run start -- -p 3210",
    url: "http://127.0.0.1:3210",
    reuseExistingServer: true,
  },
});
