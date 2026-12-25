import type { Page } from "@playwright/test";
import { expect, field, says, test, title } from "./app.ts";

test.beforeEach(({ page }) => says(page));

const text = (page: Page) => page.locator("#text");
const ready = (page: Page) => expect(field(page)).toBeFocused();

test("a book goes on from the word where somebody stopped", async ({ page }) => {
  await page.goto("/book/en.alice");
  await expect(title(page)).toHaveText(/^Alice/);
  await page.getByRole("radio", { name: "The Pool of Tears" }).check();
  await expect(page.getByText(/^\d+ pages$/)).toBeVisible();
  await page.keyboard.press("Space");
  await ready(page);

  const page1 = (await text(page).textContent()) ?? "";
  expect(page1).toMatch(/^"Curiouser and curiouser!"/);
  const cut = page1.indexOf(" ", 100);
  await page.keyboard.type(page1.slice(0, cut + 3));
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible();

  await page.goto("/book/en.alice");
  const last = page1.slice(cut - 20, cut);
  await expect(page.getByText(last)).toBeVisible();
  await page.keyboard.press("Space");
  await ready(page);
  const page2 = (await text(page).textContent()) ?? "";
  expect(page2.slice(0, 40)).toBe(page1.slice(cut + 1, cut + 41));

  // The button of the browser keeps as much, and leads where it always does.
  const again = page2.indexOf(" ", 100);
  await page.keyboard.type(page2.slice(0, again + 3));
  await page.goBack();
  await expect(field(page)).toHaveCount(0);
  await expect(page.getByText(page2.slice(again - 20, again))).toBeVisible();
  await expect(page).toHaveURL("/book/en.alice");
  await page.keyboard.press("Space");
  await ready(page);
  const page3 = (await text(page).textContent()) ?? "";
  expect(page3.slice(0, 40)).toBe(page2.slice(again + 1, again + 41));
});
