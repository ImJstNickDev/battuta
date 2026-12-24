import { defineConfig, devices } from "@playwright/test";

/** Set it to test a running container instead of a local build. */
const external = process.env["BATTUTA_BASE_URL"];
const local = "http://localhost:8431";

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: Boolean(process.env["CI"]),
  reporter: "list",
  use: { baseURL: external ?? local, locale: "en-US" },
  projects: [
    // The full browser in headless mode, not the reduced shell.
    { name: "chromium", use: { ...devices["Desktop Chrome"], channel: "chromium" } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  ...(external
    ? {}
    : {
        webServer: {
          command: "cargo run --locked --package battuta",
          cwd: "..",
          url: `${local}/api/health`,
          env: {
            BATTUTA_URL: local,
            BATTUTA_LISTEN: "127.0.0.1:8431",
            BATTUTA_DATA: "target/e2e-data",
          },
          timeout: 180_000,
        },
      }),
});
