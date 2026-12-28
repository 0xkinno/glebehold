// Browser tests against testnet. BASE_URL points them at a running or deployed site.
import { defineConfig } from "@playwright/test";

const baseURL = process.env.BASE_URL ?? "http://localhost:4173";
export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: true,
  workers: 4,
  retries: process.env.CI ? 1 : 0,
  timeout: 240_000,
  expect: { timeout: 60_000 },
  reporter: [["list"]],
  use: { baseURL, viewport: { width: 1440, height: 900 }, actionTimeout: 60_000, screenshot: "only-on-failure" },
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: "npm run build && npm run preview -w app -- --port 4173 --host localhost",
        url: baseURL,
        reuseExistingServer: true,
      },
});
