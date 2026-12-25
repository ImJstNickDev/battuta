import { type Page, expect, test } from "@playwright/test";
import { ItalianKeyboard, sayNoKeyboard } from "./italian-keyboard.ts";

const title = (page: Page) => page.getByRole("heading", { level: 1 });

/** A guest who opens the app for the first time. */
test.beforeEach(async ({ page }) => {
  await sayNoKeyboard(page);
  await page.route("**/api/info", (route) =>
    route.fulfill({
      json: {
        version: "0.0.0",
        setup: false,
        guests: true,
        boards: false,
        language: "en",
        password: 12,
        hidden: {},
        me: null,
      },
    }),
  );
  await page.goto("/");
  await expect(page).toHaveURL("/start");
  await expect(page.getByRole("heading", { level: 2 })).toBeVisible();
});

async function sayKeyboard(page: Page): Promise<void> {
  await expect(title(page)).toHaveText("Press the key to the right of the L");
  for (const key of ["Semicolon", "Quote", "Enter"]) await page.keyboard.press(key);
  await expect(title(page)).toHaveText("Do your keys say ;, ', and Enter?");
}

/** The line on the page, typed as it is. */
async function copyLine(page: Page): Promise<void> {
  await expect(page.getByLabel("Type the line here")).toBeFocused();
  await page.keyboard.type((await page.locator("#line").textContent()) ?? "", { delay: 5 });
}

async function strikeRidges(page: Page): Promise<void> {
  await expect(title(page)).toHaveText("Put your index fingers on F and J");
  await page.keyboard.press("f");
  await expect(title(page)).toHaveText("Now press J");
  await page.keyboard.press("j");
}

test("from zero to the first key without a mouse", async ({ page }) => {
  await expect(title(page)).toHaveText("Which language do you want to type in?");
  await page.keyboard.press("Space");
  await sayKeyboard(page);
  await page.keyboard.press("Space");
  await expect(title(page)).toHaveText("How do you type now?");
  // Whoever closes the page finds the same question again.
  await page.reload();
  await expect(title(page)).toHaveText("How do you type now?");
  await page.keyboard.press("Space");
  await strikeRidges(page);
  await expect(page).toHaveURL(/\/type\/stop:en\.fj\./);
  await expect(page.getByLabel("Type the text here")).toBeFocused();
  // The key that chose F and J does not type into the text by itself.
  const text = (await page.locator("#text").textContent()) ?? "";
  await page.keyboard.type(text);
  await expect(title(page)).toHaveText("First stop!");
  // The questions are over.
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible();
  await expect(page).toHaveURL("/");
});

test("whoever types without looking begins after the letters", async ({ page }) => {
  await page.keyboard.press("Space");
  await sayKeyboard(page);
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "No, I can already type" }).click();
  await copyLine(page);
  await expect(title(page)).toHaveText("Now without looking at the keys");
  // Whoever closes the page here has typed something, and has not begun yet.
  await page.goto("/");
  await expect(title(page)).toHaveText("How do you type now?");
  await page.getByRole("button", { name: "No, I can already type" }).click();
  await copyLine(page);
  await expect(title(page)).toHaveText("Now without looking at the keys");
  await copyLine(page);
  await expect(title(page)).toContainText("without looking");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("From words");
  await page.keyboard.press("Space");
  await strikeRidges(page);
  await expect(page).toHaveURL(/\/type\/stop:en\.(?!fj)/);
});

test("whoever has begun comes back only to say how they type", async ({ page }) => {
  // Only the app during development knows the simulated people.
  await page.goto(`${process.env["BATTUTA_LOOK_URL"]}/start?as=first`);
  await expect(title(page)).toHaveText("How do you type now?");
});

test("goes back from the last question", async ({ page }) => {
  await page.keyboard.press("Space");
  await sayKeyboard(page);
  await page.keyboard.press("Space");
  await page.keyboard.press("Space");
  await expect(title(page)).toHaveText("Put your index fingers on F and J");
  await page.getByRole("button", { name: "Go back" }).click();
  await expect(title(page)).toHaveText("How do you type now?");
});

test("says it when a part of the page cannot be loaded", async ({ page }) => {
  await page.keyboard.press("Space");
  await sayKeyboard(page);
  await page.keyboard.press("Space");
  await expect(title(page)).toHaveText("How do you type now?");
  await page.route(/Show/u, (route) => route.abort());
  const again = page.waitForEvent("load");
  await page.getByRole("button", { name: "No, I can already type" }).click();
  // After an update the parts have other names: the page is read once more by itself.
  await again;
  await page.getByRole("button", { name: "No, I can already type" }).click();
  await expect(title(page)).toHaveText("There was an error");
});

test("whoever has to look hears what it costs, and chooses", async ({ page }) => {
  await page.keyboard.press("Space");
  await sayKeyboard(page);
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "No, I can already type" }).click();
  await copyLine(page);
  await page.getByRole("button", { name: "I can’t do it" }).click();
  await expect(page.getByText("You’ll type more slowly for a few weeks")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("From F and J");
  await expect(page.getByRole("button", { name: "No, start from words" })).toBeVisible();
});

test("corrects a keyboard that is not the one of the computer", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium accepts keys of another layout");
  await page.keyboard.press("Space");
  await expect(title(page)).toHaveText("Press the key to the right of the L");
  // Another key does not count, and the page says so.
  await page.keyboard.press("k");
  await expect(page.getByRole("status").filter({ hasText: "You pressed K" })).toBeVisible();
  await sayKeyboard(page);
  await page.getByRole("button", { name: "No, they say something else" }).click();
  await expect(title(page)).toHaveText("Your computer is set to another keyboard");
  await page.keyboard.press("Space");
  await expect(title(page)).toHaveText("Press the key to the right of the L");
  const keyboard = await ItalianKeyboard.connect(page);
  await keyboard.type("òàù");
  await expect(title(page)).toHaveText("Do your keys say ò, à, and ù?");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("Italian");
});

test("asks nobody to press three keys where the browser says which keyboard it is", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const keys = new Map([
      ["Semicolon", "ò"],
      ["Quote", "à"],
      ["Backslash", "ù"],
    ]);
    const getLayoutMap = async () => keys;
    Object.defineProperty(navigator, "keyboard", { value: { getLayoutMap } });
  });
  await page.reload();
  await expect(title(page)).toHaveText("Which language do you want to type in?");
  await page.keyboard.press("Space");
  await expect(title(page)).toHaveText("Do your keys say ò, à, and ù?");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("Italian");
  await page.getByRole("button", { name: "Go back" }).click();
  await expect(title(page)).toHaveText("Which language do you want to type in?");
  await page.keyboard.press("Space");
  // The computer can be wrong: then the keys decide.
  await page.getByRole("button", { name: "No, they say something else" }).click();
  await sayKeyboard(page);
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Change US" })).toBeVisible();
});

test("shows every keyboard to whoever has one that we do not know", async ({ page }) => {
  await page.keyboard.press("Space");
  await expect(title(page)).toHaveText("Press the key to the right of the L");
  await page.evaluate(() => {
    for (const [code, key] of [
      ["Semicolon", "ö"],
      ["Quote", "ä"],
      ["Backslash", "#"],
    ] as const)
      dispatchEvent(new KeyboardEvent("keydown", { code, key, cancelable: true }));
  });
  await expect(title(page)).toHaveText("We don’t have your keyboard");
  await page.getByRole("button", { name: /Italian$/ }).click();
  await expect(title(page)).toHaveText("How do you type now?");
  await expect(page.getByRole("button", { name: "Change Italian" })).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("says that a keyboard is needed, and lets look around", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "only Chromium takes the mouse away");
    await expect(title(page)).toHaveText("You need a keyboard");
    await page.getByRole("button", { name: "See the path" }).click();
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible();
  });
});

test("whoever has one hand sees that hand type, and both when they change their mind", async ({
  page,
}) => {
  await page.keyboard.press("Space");
  await sayKeyboard(page);
  await page.keyboard.press("Space");
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "I don’t use all my fingers" }).click();
  const finger = (name: string) => page.getByRole("checkbox", { name });
  await expect(finger("left little finger")).toBeFocused();
  for (let left = 0; left < 4; left++) {
    await page.keyboard.press("Space");
    await page.keyboard.press("Tab");
  }
  await expect(finger("left thumb")).not.toBeChecked();
  await expect(page.getByText("Switch on “Sticky Keys”")).toBeVisible();
  await expect(title(page)).toHaveText("Put your index finger on F, little finger on J");
  await page.keyboard.press("f");
  await expect(title(page)).toHaveText("Now press J");
  await page.keyboard.press("j");

  /** As far as the first J that comes after an F. */
  const typeToJ = async () => {
    await expect(page.getByLabel("Type the text here")).toBeFocused();
    const text = (await page.locator("#text").textContent()) ?? "";
    await page.keyboard.type(text.slice(0, text.indexOf("fj") + 1));
  };
  const next = (words: RegExp) => page.getByRole("status").filter({ hasText: words });
  await typeToJ();
  await expect(next(/j: right little finger/u)).toBeAttached();
  await expect(page.locator('.hand.in [data-off="!9"].in')).toBeAttached();
  await expect(page.locator(".hand.in")).toHaveCount(1);

  await page.goto("/settings/play");
  for (const name of ["index", "middle", "ring", "little"])
    await finger(`left ${name} finger`).check();
  await expect(page.getByText("Switch on “Sticky Keys”")).toBeHidden();
  await page.goBack();
  await typeToJ();
  await expect(next(/j: right index finger/u)).toBeAttached();
  await expect(page.locator(".hand.in")).toHaveCount(2);
});
