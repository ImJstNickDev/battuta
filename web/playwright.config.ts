import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";

/** Set it to test a running container instead of a local build. */
const external = process.env["BATTUTA_BASE_URL"];
const port = process.env["BATTUTA_E2E_PORT"] ?? "8431";
const local = `http://localhost:${port}`;

/**
 * The app during development: it can show the page of a lesson with any text, and its `content/`
 * has one more language, which nobody has told the code about.
 */
const look = process.env["BATTUTA_LOOK_URL"] ?? "http://127.0.0.1:8434";
process.env["BATTUTA_LOOK_URL"] = look;
const development = {
  command: `node tests/invented.ts && pnpm exec vite --port ${new URL(look).port}`,
  env: { BATTUTA_CONTENT: resolve(import.meta.dirname, "../target/invented") },
  url: look,
  reuseExistingServer: true,
};

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: Boolean(process.env["CI"]),
  reporter: "list",
  // A busy computer needs many seconds for a page. What works passes just as quickly as before.
  timeout: 90_000,
  expect: { timeout: 20_000 },
  // Answers written by a test would not reach a page with a service worker.
  use: { baseURL: external ?? local, locale: "en-US", serviceWorkers: "block" },
  projects: [
    // The full browser in headless mode, not the reduced shell.
    { name: "chromium", use: { ...devices["Desktop Chrome"], channel: "chromium" } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: external
    ? [development]
    : [
        development,
        {
          command: "cargo run --locked --package battuta",
          cwd: "..",
          url: `${local}/api/health`,
          env: {
            BATTUTA_URL: local,
            BATTUTA_LISTEN: `127.0.0.1:${port}`,
            BATTUTA_DATA: `target/e2e-data-${port}`,
          },
          timeout: 180_000,
        },
      ],
});
