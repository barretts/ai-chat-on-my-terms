import { defineConfig, devices } from "@playwright/test";
import { resolve } from "node:path";

const resultsDirectory = process.env.LOCALLAB_UI_RESULTS
  ? resolve(process.env.LOCALLAB_UI_RESULTS)
  : resolve(__dirname, "../../tmp/mobile-ui-results");
const previewUrl = process.env.LOCALLAB_UI_BASE_URL ?? "http://localhost:8081";
const previewPort = new URL(previewUrl).port || "8081";
// Google Chrome by default. Set LOCALLAB_UI_BROWSER=chromium to use
// Playwright's own Chromium instead, for machines where a managed Chrome
// turns remote debugging off shortly after launch and ends the session.
const browser =
  process.env.LOCALLAB_UI_BROWSER === "chromium" ? {} : { channel: "chrome" };
const pnpm =
  process.platform === "win32"
    ? "powershell -NoProfile -File tools/run-pnpm.ps1"
    : "pnpm";

export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  timeout: 90_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  outputDir: resultsDirectory,
  reporter: [
    ["list"],
    ["json", { outputFile: resolve(resultsDirectory, "report.json") }],
  ],
  use: {
    baseURL: previewUrl,
    ...browser,
    actionTimeout: 15_000,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 900 } } },
    {
      name: "phone",
      use: {
        ...devices["iPhone 13"],
        defaultBrowserType: "chromium",
        ...browser,
      },
    },
  ],
  webServer: {
    command: `${pnpm} --filter @locallab/mobile exec expo start --localhost --port ${previewPort} --no-dev`,
    url: previewUrl,
    cwd: "../..",
    reuseExistingServer: true,
    timeout: 180_000,
    env: { CI: "true" },
  },
});
