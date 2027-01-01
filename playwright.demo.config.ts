import { defineConfig, devices } from "@playwright/test";

/** Journey on the demo site and its own database: `npm run demo:test` (after `npm run demo:build`). */
const PORT = 3201;

export default defineConfig({
  testDir: "tests/demo",
  workers: 1,
  retries: 0,
  timeout: 4 * 60_000,
  expect: { timeout: 20_000 },
  reporter: [["list"]],
  outputDir: "e2e/.output/demo-results",
  use: { ...devices["Desktop Chrome"], baseURL: `http://localhost:${PORT}`, screenshot: "only-on-failure", navigationTimeout: 60_000, actionTimeout: 20_000 },
  webServer: {
    command: `node --import ./e2e/cloudinary-server-mock.mjs node_modules/next/dist/bin/next start --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
