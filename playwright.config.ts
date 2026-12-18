import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.smoke.ts",
  forbidOnly: Boolean(process.env.CI),
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 12_000 },
  reporter: "list",
  use: {
    baseURL,
    browserName: "chromium",
    viewport: { width: 320, height: 820 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm run build && npm run start -- --hostname 127.0.0.1 --port 3100",
    url: baseURL,
    timeout: 120_000,
    env: {
      NODE_OPTIONS: [process.env.NODE_OPTIONS, "--import=./e2e/open-food-facts.mjs"].filter(Boolean).join(" "),
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
