import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { type Page, expect, test } from "@playwright/test";

// `invented.ts` has put a language and a keyboard in the `content/` of the app during development.
test.use({ baseURL: process.env["BATTUTA_LOOK_URL"] ?? "", locale: "qaa" });

test.beforeEach(async ({ page }) => {
  // Chromium has the keyboard of the machine. The others leave it to the language.
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "keyboard", { value: undefined }),
  );
  await page.route("**/api/info", (route) =>
    route.fulfill({
      json: {
        version: "0.0.0",
        setup: false,
        guests: true,
        boards: true,
        language: "en",
        password: 12,
        hidden: {},
        me: null,
      },
    }),
  );
});

/** The text that has to be typed. */
async function textOn(page: Page): Promise<string> {
  const text = page.locator(".light");
  await expect(text).toBeVisible();
  return (await text.textContent()) ?? "";
}

test("the checks have nothing against a new language, and look at nothing else", () => {
  const cwd = resolve(import.meta.dirname, "../..");
  const env = { ...process.env, BATTUTA_CONTENT: resolve(cwd, "target/invented") };
  const check = (what: string) =>
    spawnSync(process.execPath, ["tools/content.ts", "check", what], {
      cwd,
      env,
      encoding: "utf8",
    });
  const { status, stdout } = check("qaa");
  expect(status).toBe(0);
  expect(stdout).toContain("languages/qaa/words.tsv");
  expect(stdout).not.toContain("languages/en/");
  // A name written wrongly does not pass for a language without mistakes.
  expect(check("qa").status).toBe(1);
});

test("somebody who speaks it goes from the first visit to the first keys", async ({ page }) => {
  const title = page.getByRole("heading", { level: 1 });
  const answer = page.getByRole("heading", { level: 2 });
  const press = (code: string, key: string) =>
    page.evaluate(
      (init) => {
        document.body.dispatchEvent(new KeyboardEvent("keydown", { ...init, bubbles: true }));
      },
      { code, key },
    );

  await page.goto("/");
  await expect(answer).toHaveText("Invented");
  await page.keyboard.press("Space");
  // The three keys at the right of the L say which keyboard it is.
  await expect(title).toHaveText(/right of the L/u);
  await press("Semicolon", "ø");
  await press("Quote", "'");
  await press("Backslash", "\\");
  await expect(answer).toHaveText("Invented");
  await page.keyboard.press("Space");
  await expect(answer).toHaveText("From zero");
  await page.keyboard.press("Space");
  await expect(title).toHaveText(/F and J/u);
  await page.keyboard.type("fj");

  await expect(page).toHaveURL("/type/stop:qaa.fj.1");
  const text = await textOn(page);
  expect(text).toMatch(/^[fj ]+$/u);
  await page.keyboard.type(text);
  await expect(title).toHaveText(/first stop!/iu);
});

test("later the texts are in that language, on its keyboard", async ({ page }) => {
  await page.goto("/type/test:50w");
  const text = await textOn(page);
  expect(text).toContain("ø");
  expect(text).not.toMatch(/w/iu);
  await page.keyboard.type(text.slice(0, 30));
  await expect(page.locator(".light .now")).toHaveText(text.charAt(30).trim() || /^\s$/u);
  await expect(page.locator(".dark .wrong, .dark .slipped")).toHaveCount(0);
});
