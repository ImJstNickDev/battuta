import type { Page } from "@playwright/test";
import { expect, lookTest as test, news, textOf, title } from "./app.ts";

// Whoever hates waiting: what comes next is here before they ask, and a wait says that it is one.

/** The network keeps a part of the app until it is let go. */
async function hold(page: Page, part: RegExp) {
  const held = Promise.withResolvers<void>();
  await page.route(part, async (route) => {
    await held.promise;
    await route.continue();
  });
  return held;
}
const moment = (page: Page) => news(page).filter({ hasText: "One moment" });

const field = (page: Page) => page.getByLabel(/^Type the (text here|falling words)$/);

test("the text of the space bar comes while somebody still looks at the path", async ({ page }) => {
  // The page of a game is the last thing that a text asks for: this stop is one.
  const game = "/src/pages/lesson/Beat.svelte";
  const asked = page.waitForRequest((request) => request.url().endsWith(game));
  await page.goto("/?as=first");
  await expect(page.getByRole("button", { name: "Press space" })).toBeVisible();
  await asked;
  await page.evaluate((path) => import(path), game);
  await page.context().setOffline(true);
  await page.keyboard.press("Space");
  await expect(field(page)).toBeFocused();
});

test("the path stays until there is something to type, and says that it is on its way", async ({
  page,
}) => {
  const held = await hold(page, /lesson\/Lesson\.svelte/u);
  // Firefox calls a page loaded only once the parts that it asked for are here too.
  await page.goto("/?as=first", { waitUntil: "commit" });
  await expect(page.getByRole("button", { name: "Press space" })).toBeVisible();
  const path = await title(page).textContent();
  await page.keyboard.press("Space");
  await expect(page).toHaveURL(/\/type\//u);
  await expect(moment(page)).toBeAttached();
  await expect(title(page)).toHaveText(path ?? "");
  held.resolve();
  await expect(field(page)).toBeFocused();
});

test("whoever goes somewhere else meanwhile does not wait any more", async ({ page }) => {
  await page.goto("/branches?as=finished");
  await expect(title(page)).toHaveText("Choose a branch");
  const held = await hold(page, /pages\/path\/Reading\.svelte/u);
  await page.getByRole("button", { name: "Alice’s Adventures in Wonderland" }).click();
  await expect(moment(page)).toBeAttached();
  await page.getByRole("link", { name: "Shop" }).click();
  await expect(title(page)).toContainText("points");
  await expect(moment(page)).toBeHidden();
  held.resolve();
  // The book is here now, and nobody wants it.
  await page.evaluate((path) => import(path), "/src/pages/path/Reading.svelte");
  await expect(page).toHaveURL("/shop");
});

test("a question of the first visit stays until the next one is here", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/start?as=first");
  await expect(title(page)).toHaveText("How do you type now?");
  const held = await hold(page, /pages\/start\/Show\.svelte/u);
  await page.getByRole("button", { name: "No, I can already type" }).click();
  await expect(moment(page)).toBeAttached();
  // The ball does not beat here.
  await expect(page.getByRole("img", { name: "Battuta" })).toHaveCSS("content", '"…"', {
    pseudo: "after",
  });
  await expect(title(page)).toHaveText("How do you type now?");
  held.resolve();
  await expect(title(page)).not.toHaveText("How do you type now?");
});

/** How often the window was painted without a title and without a text to type. */
const watchForGaps = (page: Page) =>
  page.evaluate(() => {
    const seen = { gaps: 0 };
    Object.assign(globalThis, { seen });
    const look = () => {
      if (!document.querySelector("h1, textarea")) seen.gaps += 1;
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
const gaps = (page: Page) =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- written just above
  page.evaluate(() => (globalThis as unknown as { seen: { gaps: number } }).seen.gaps);

test("from the branches to a book and from page to page of it, nothing is ever empty", async ({
  page,
}) => {
  await page.goto("/branches?as=finished");
  await expect(title(page)).toHaveText("Choose a branch");
  await watchForGaps(page);
  await page.getByRole("button", { name: "Alice’s Adventures in Wonderland" }).click();
  await expect(title(page)).toContainText("Alice");
  await page.keyboard.press("Space");
  // From the second page on, all of them have the same address.
  const pages: string[] = [];
  for (const _ of [1, 2, 3]) {
    pages.push(await textOf(page));
    await page.keyboard.type(pages.at(-1) ?? "");
    // Until then the space bar would find the text that is over, and go nowhere.
    await expect(field(page)).toHaveCount(0);
    await expect(async () => {
      await page.keyboard.press("Space");
      await expect(field(page)).toBeFocused({ timeout: 300 });
    }).toPass();
  }
  expect(await gaps(page)).toBe(0);
  // And each of them counts, or it would come again.
  expect(new Set([...pages, await textOf(page)]).size).toBe(4);
});
