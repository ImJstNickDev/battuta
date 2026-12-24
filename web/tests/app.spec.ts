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

test("erases a whole word", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Text to type")).toBeFocused();
  await page.keyboard.type("Perché ix");
  await expect(wrong(page)).toHaveText("l");
  const mac = await page.evaluate(() => navigator.platform.startsWith("Mac"));
  await page.keyboard.press(mac ? "Alt+Backspace" : "Control+Backspace");
  await expect(page.locator(".page .right")).toHaveCount(7);
  await expect(wrong(page)).toHaveCount(0);
});

test("follows the hand when the text does not fit in the window", async ({ page }) => {
  // A window of 1280 by 720 at 400% zoom.
  await page.setViewportSize({ width: 320, height: 180 });
  await page.goto("/");
  await expect(page.getByLabel("Text to type")).toBeFocused();
  await page.keyboard.type(TEXT.slice(0, -1));
  await expect(page.locator(".caret")).toBeInViewport({ ratio: 1 });
});

test("types the characters of AltGr", async ({ page }) => {
  await page.goto("/");
  const field = page.getByLabel("Text to type");
  await expect(field).toBeFocused();
  // No browser lets a test press AltGr, so these events are made by hand. Some
  // systems report it as Ctrl and Alt together.
  await field.evaluate((element) => {
    const key = { key: "@", modifierAltGraph: true, bubbles: true, cancelable: true };
    for (const event of [
      new KeyboardEvent("keydown", { ...key, code: "Semicolon" }),
      new KeyboardEvent("keydown", { ...key, code: "KeyQ", ctrlKey: true, altKey: true }),
    ]) {
      element.dispatchEvent(event);
    }
  });
  await expect(wrong(page)).toHaveText(["P", "e"]);
});

test("types a letter made with a dead key once", async ({ page }) => {
  await page.goto("/");
  const field = page.getByLabel("Text to type");
  await expect(field).toBeFocused();
  await page.keyboard.type("Perch");
  // Events made by hand, in the order of systems that cannot run here.
  const left = await field.evaluate((element) => {
    const press = (key: string, code: string, keyCode = 0) =>
      element.dispatchEvent(
        new KeyboardEvent("keydown", { key, code, keyCode, bubbles: true, cancelable: true }),
      );
    // Safari sends the key after the letter it made.
    element.dispatchEvent(new CompositionEvent("compositionend", { data: "é", bubbles: true }));
    press("é", "KeyE", 229);
    // Windows says "t" where the text will be "'t": the browser must write it.
    press("Dead", "Quote");
    return press("t", "KeyT");
  });
  expect(left).toBe(true);
  await expect(page.locator(".page .right")).toHaveCount(6);
  await expect(wrong(page)).toHaveCount(0);
});

test("a key still held does not type into a new text", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Text to type")).toBeFocused();
  await page.keyboard.type(TEXT);
  const status = page.getByRole("status");
  await expect(status).toBeFocused();
  // One space too many does not throw the result away.
  await page.keyboard.press("Space");
  await expect(status).toBeVisible();
  await page.keyboard.press("Tab");
  await page.keyboard.down("Enter");
  await expect(page.getByLabel("Text to type")).toBeFocused();
  await page.keyboard.down("Enter");
  await expect(wrong(page)).toHaveCount(0);
  await page.keyboard.up("Enter");
});

test("shortcuts are left to the browser", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Text to type")).toBeFocused();
  // The window hears a key after the field, which may have cancelled it.
  const cancelled = await page.evaluateHandle(() => {
    const keys: string[] = [];
    addEventListener("keydown", (event) => event.defaultPrevented && keys.push(event.code));
    return keys;
  });
  await page.keyboard.press("Control+KeyC");
  await page.keyboard.press("Alt+KeyD");
  expect(await cancelled.jsonValue()).toEqual([]);
  await page.keyboard.press("Tab");
  await expect(page.locator(".page .right, .page .wrong")).toHaveCount(0);
  await expect(page.getByLabel("Text to type")).not.toBeFocused();
});

test("a menu opened with Alt does not block its key", async ({ page }) => {
  await page.goto("/");
  const field = page.getByLabel("Text to type");
  await expect(field).toBeFocused();
  // The menu keeps the `keyup`, and the page never hears it.
  await field.dispatchEvent("keydown", { key: "p", code: "KeyP", altKey: true, bubbles: true });
  await page.keyboard.type("P");
  await expect(page.locator(".page .right")).toHaveText("P");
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
