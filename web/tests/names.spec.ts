import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { expect, field, lookAround, lookTest as test, textOf, title } from "./app.ts";
import { ItalianKeyboard } from "./italian-keyboard.ts";

const NAMES = readFileSync(
  join(import.meta.dirname, "../../content/languages/it/names.tsv"),
  "utf8",
).split("\n");

/**
 * Opens a stop of the Italian path, whatever comes before it: only the app during development lets
 * us put the path behind by hand.
 */
async function openStop(page: Page, unit: string, stop: number): Promise<string> {
  const text = page.locator("#text");
  const before = (await text.count()) > 0 ? await text.innerText() : undefined;
  await page.evaluate(
    async ({ start, next }) => {
      // The address of the page, not a file of the tests.
      const path = "/src/state/app.svelte.ts";
      const { app } = await import(path);
      app.set("language", "it");
      app.set("layout", "it-windows");
      await app.startAt(start);
      history.pushState(null, "", `/type/${next}`);
      dispatchEvent(new PopStateEvent("popstate"));
    },
    { start: unit, next: `stop:${unit}.${stop}` },
  );
  // The lesson before stays until this one is ready.
  if (before) await expect(text).not.toHaveText(before, { useInnerText: true });
  return textOf(page);
}

test("a teacher finds names that everybody knows, and no key alone for two minutes", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "only Chromium accepts keys of another layout");
  await lookAround(page);
  await page.goto("/");
  await expect(title(page)).toBeVisible();

  const people = await openStop(page, "it.people", 1);
  const names = people.match(/\p{Lu}\p{L}+/gu) ?? [];
  expect(names.length).toBeGreaterThan(5);
  for (const name of names) expect(NAMES).toContain(name);

  const keyboard = await ItalianKeyboard.connect(page);
  await keyboard.type(people);
  await expect(field(page)).toHaveCount(0);

  // One finger is not left alone with one key for two minutes.
  const quotes = await openStop(page, "it.quotes", 1);
  expect(quotes).toMatch(/"/u);
  expect(quotes.match(/\p{L}/gu)?.length ?? 0).toBeGreaterThan(quotes.length / 5);

  // `è` and `é` are the same key: they stand among letters of the other fingers.
  const accents = await openStop(page, "it.e-accents", 1);
  expect(accents).toMatch(/[èé]/u);
  expect(accents.match(/[fjdkslagh]/gu)?.length ?? 0).toBeGreaterThan(accents.length / 5);
});
