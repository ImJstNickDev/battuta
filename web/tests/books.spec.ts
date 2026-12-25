import { type Page, expect, test } from "@playwright/test";

test.beforeEach(({ page }) =>
  page.route("**/api/info", (route) =>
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
  ),
);

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const text = (page: Page) => page.locator("#text");
const ready = (page: Page) => expect(page.getByLabel("Type the text here")).toBeFocused();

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
});
