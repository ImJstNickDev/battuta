import { type Page, expect, test } from "@playwright/test";

// The path is put behind by hand: only the app during development lets us.
test.use({ baseURL: process.env["BATTUTA_LOOK_URL"] ?? "" });

/** Opens a stop as if everything before the last unit was done. */
async function open(page: Page, stop: string): Promise<string> {
  await page.addInitScript(() => sessionStorage.setItem("battuta:later", "1"));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.evaluate(async (next) => {
    // An address of the page, not a file of the tests.
    const state = "/src/state/app.svelte.ts";
    const { app } = await import(state);
    await app.startAt("en.page");
    history.pushState(null, "", `/type/stop:${next}`);
    dispatchEvent(new PopStateEvent("popstate"));
  }, stop);
  await expect(page.getByLabel("Type the text here")).toBeFocused();
  return (await page.locator("#text").textContent()) ?? "";
}

test("the first lesson of a mark has it around letters, and can be typed to the end", async ({
  page,
}) => {
  const text = await open(page, "en.quotes.1");
  for (const group of text.trim().split(/\s+/u)) expect(group).toMatch(/^"[a-z]{1,3}"$/u);
  await page.keyboard.type(text);
  await expect(page.getByLabel("Type the text here")).toHaveCount(0);
});

test("a late review asks again for a mark learnt long before", async ({ page }) => {
  expect(await open(page, "en.facts.5")).toMatch(/\(\p{L}[^()]*\)/u);
});
