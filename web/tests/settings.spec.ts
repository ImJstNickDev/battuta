import { readFileSync } from "node:fs";
import { type Page, expect, test } from "@playwright/test";

/** A guest: everything stays in the browser, and the server only says what it is like. */
test.beforeEach(async ({ page }) => {
  await page.route("**/api/info", (route) =>
    route.fulfill({
      json: {
        version: "0.0.0",
        setup: false,
        guests: true,
        boards: true,
        language: "en",
        password: 12,
        contact: "Ada, ada@example.org",
        hidden: {},
        me: null,
      },
    }),
  );
});

const question = (page: Page, name: string) => page.getByRole("radiogroup", { name });
const answer = (page: Page, asked: string, name: string) =>
  question(page, asked).getByRole("radio", { name, exact: true });

/** What the browser has written down: a page that is read again at once does not wait for it. */
const written = (page: Page, key: string) =>
  page.evaluate(async (id) => {
    const opening = indexedDB.open("battuta-guest");
    await new Promise((resolve) => (opening.onsuccess = resolve));
    const reading = opening.result.transaction("settings").objectStore("settings").get(id);
    await new Promise((resolve) => (reading.onsuccess = resolve));
    opening.result.close();
    return reading.result?.value;
  }, key);

test("an answer counts at once and stays", async ({ page }) => {
  await page.goto("/settings");
  await answer(page, "Which language do you want to type in?", "Italiano").check();
  await page.getByRole("link", { name: "Lessons" }).click();
  await answer(page, "What happens when you make a mistake?", "The text goes on").check();
  await page.getByRole("link", { name: "Appearance" }).click();
  await answer(page, "Light or dark?", "Dark").check();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await expect.poll(() => written(page, "theme")).toBe("dark");
  await page.reload();
  await expect(answer(page, "Light or dark?", "Dark")).toBeChecked();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await page.getByRole("link", { name: "Lessons" }).click();
  await expect(
    answer(page, "What happens when you make a mistake?", "The text goes on"),
  ).toBeChecked();
  await page.getByRole("link", { name: "What you type" }).click();
  await expect(answer(page, "Which language do you want to type in?", "Italiano")).toBeChecked();
});

test("another language of the interface speaks at once, on the same page", async ({ page }) => {
  await page.goto("/settings/look");
  // The page is read again: `check` would look for an answer that has another name by now.
  await answer(page, "Which language do you want Battuta in?", "Italiano").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Come vuoi vedere Battuta?");
});

test("three keys find the keyboard, and the focus stays where it was", async ({ page }) => {
  await page.goto("/settings");
  const ask = "Which keyboard do you have?";
  await answer(page, ask, "UK").check();
  await page.getByRole("button", { name: "Find it with three keys" }).click();
  await expect(page.getByText("Press the key to the right of the L")).toBeVisible();
  // A key that nobody asked for changes nothing.
  for (const key of ["KeyL", "Semicolon", "Quote", "Enter"]) await page.keyboard.press(key);
  await expect(page.getByText("It’s this one: US.")).toBeVisible();
  await expect(answer(page, ask, "US")).toBeChecked();
  await expect(page.getByRole("button", { name: "Find it with three keys" })).toBeFocused();
  // This button goes away.
  await page.getByRole("button", { name: "Show the other keyboards" }).click();
  await expect(question(page, ask).getByRole("radio", { checked: true })).toBeFocused();
});

test("a guest takes a copy away, and erases everything only after a question", async ({ page }) => {
  await page.goto("/settings/data");
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download everything" }).click();
  const file = await (await waiting).path();
  expect(JSON.parse(readFileSync(file, "utf8"))).toMatchObject({ app: "battuta", runs: [] });

  const erase = page.getByRole("button", { name: "Delete everything" });
  await erase.click();
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
  await erase.click();
  await expect(page.getByText("Everything deleted.")).toBeVisible();
});

test("the sources and the contact are the real ones", async ({ page }) => {
  await page.goto("/sources");
  await expect(page.getByRole("link", { name: "Le avventure di Pinocchio" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Atkinson Hyperlegible Next" })).toBeVisible();
  // Of the shop.
  await expect(page.getByRole("link", { name: "Literata" })).toBeVisible();
  await page.goto("/privacy");
  await expect(page.getByRole("link", { name: "ada@example.org" })).toHaveAttribute(
    "href",
    "mailto:ada@example.org",
  );
});
