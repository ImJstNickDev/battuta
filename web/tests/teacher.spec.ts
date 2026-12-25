import type { Page } from "@playwright/test";
import { expect, field, lookAround, lookTest as test, textOf, title } from "./app.ts";

/**
 * Opens a stop as if everything before the last unit was done: only the app during development lets
 * us put the path behind by hand.
 */
async function open(page: Page, stop: string): Promise<string> {
  await lookAround(page);
  await page.goto("/");
  await expect(title(page)).toBeVisible();
  await page.evaluate(async (next) => {
    // An address of the page, not a file of the tests.
    const state = "/src/state/app.svelte.ts";
    const { app } = await import(state);
    await app.startAt("en.page");
    history.pushState(null, "", `/type/stop:${next}`);
    dispatchEvent(new PopStateEvent("popstate"));
  }, stop);
  return textOf(page);
}

test("the first lesson of a mark has it around letters, and can be typed to the end", async ({
  page,
}) => {
  const text = await open(page, "en.quotes.1");
  for (const group of text.trim().split(/\s+/u)) expect(group).toMatch(/^"[a-z]{1,3}"$/u);
  await page.keyboard.type(text);
  await expect(field(page)).toHaveCount(0);
});

test("a late review asks again for a mark learnt long before", async ({ page }) => {
  expect(await open(page, "en.facts.5")).toMatch(/\(\p{L}[^()]*\)/u);
});
