import { defineConfig } from "@playwright/test";

// Runs against the local database only. See tests/e2e/support/local.ts.
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: [
    "./tests/e2e/support/setup.ts",
    "./tests/e2e/support/payments.ts",
  ],
  globalTeardown: "./tests/e2e/support/setup.ts",
  fullyParallel: true,
  workers: 4,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3410",
    viewport: { width: 1280, height: 900 },
    actionTimeout: 10_000,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    // Builds the site, then starts it twice: once normally on 3410 and once on 3411
    // with a database address that does not answer.
    command: "bash tests/e2e/support/serve.sh",
    url: "http://127.0.0.1:3410/icon.svg",
    timeout: 180_000,
    reuseExistingServer: false,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
  },
});
