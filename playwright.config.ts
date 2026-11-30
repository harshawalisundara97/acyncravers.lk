import { defineConfig, devices } from "@playwright/test";
import { BASE_URL } from "./e2e/e2e-env.mjs";

/** Phase 1 E2E (T-15). `npm run test:e2e` — starts its own dev server on a fresh E2E database. */
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  // Dev server compiles each route on first hit.
  timeout: 10 * 60_000,
  expect: { timeout: 60_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: "e2e/.output/report" }]],
  outputDir: "e2e/.output/results",
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    navigationTimeout: 120_000,
    actionTimeout: 60_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node e2e/start-server.mjs",
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 5 * 60_000,
  },
});
