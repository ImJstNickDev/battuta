import { type Page, expect, test } from "@playwright/test";
import { ItalianKeyboard } from "./italian-keyboard.ts";

const TEXT = "Perché il gatto dorme già così tanto? Sarà l'età, o forse è più furbo di noi.";

/** Fails the test on anything the content security policy blocks. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      console.error(`blocked by policy: ${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  page.on("console", (message) => {
    if (message.type() === "error" && message.text().startsWith("blocked by policy")) {
      throw new Error(message.text());
    }
  });
});

const wrong = (page: Page) => page.locator(".page .wrong");

test("types a whole Italian text with real key presses", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium accepts keys of another layout");
  await page.goto("/");
  await expect(page.getByLabel("Text to type")).toBeFocused();
  const keyboard = await ItalianKeyboard.connect(page);
  await keyboard.type(TEXT);
  await expect(page.getByRole("status")).toHaveText("Done, with no mistakes.");
});

test("accepts characters that arrive without a key press", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Text to type")).toBeFocused();
  await page.keyboard.type(TEXT);
  await expect(page.getByRole("status")).toHaveText("Done, with no mistakes.");
});

test("shows a mistake and counts it even when corrected", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Text to type")).toBeFocused();
  await page.keyboard.type("Pwr");
  await expect(wrong(page)).toHaveText("e");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await expect(wrong(page)).toHaveCount(0);
  await page.keyboard.type(TEXT.slice(1));
  await expect(page.getByRole("status")).toHaveText("Done, with 1 mistake.");
});

test("holding a key types it once", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Text to type")).toBeFocused();
  for (let press = 0; press < 5; press++) await page.keyboard.down("P");
  await page.keyboard.up("P");
  await page.keyboard.type("er");
  await expect(page.locator(".page .right")).toHaveText(["P", "e", "r"]);
});

test("shortcuts are left to the browser", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Text to type")).toBeFocused();
  await page.keyboard.press("Control+KeyC");
  await page.keyboard.press("Tab");
  await expect(page.locator(".page .right, .page .wrong")).toHaveCount(0);
  await expect(page.getByLabel("Text to type")).not.toBeFocused();
});

test("keeps working when the server does not answer", async ({ page }) => {
  await page.route("**/api/**", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByText("The server is not answering.")).toBeVisible();
  await page.keyboard.type(TEXT);
  await expect(page.getByRole("status")).toHaveText("Done, with no mistakes.");
});

test("changes language and remembers it", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByText(/^Version \d+\.\d+\.\d+$/)).toBeVisible();
  await page.getByLabel("Language").selectOption("it");
  await expect(page.getByLabel("Lingua")).toHaveValue("it");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "it");
  await expect(page.getByLabel("Testo da scrivere")).toBeFocused();
});

test("follows the language of the browser", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ locale: "it-IT", ...(baseURL ? { baseURL } : {}) });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.getByText("Impara a scrivere senza guardare la tastiera.")).toBeVisible();
  await context.close();
});

test("answers compressed and cacheable", async ({ request }) => {
  const page = await request.get("/", { headers: { "accept-encoding": "br" } });
  expect(page.headers()).toMatchObject({ "content-encoding": "br", "cache-control": "no-cache" });
  const script = /\/assets\/[^"]+\.js/.exec(await page.text())?.[0];
  expect(script).toBeDefined();
  const answer = await request.get(script ?? "");
  expect(answer.headers()["cache-control"]).toBe("public, max-age=31536000, immutable");
});
