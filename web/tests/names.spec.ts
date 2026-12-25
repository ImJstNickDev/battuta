import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Page, expect, test } from "@playwright/test";
import { ItalianKeyboard } from "./italian-keyboard.ts";

// The path is put behind by hand: only the app during development lets us.
test.use({ baseURL: process.env["BATTUTA_LOOK_URL"] ?? "" });

const NAMES = readFileSync(
  join(import.meta.dirname, "../../content/languages/it/names.tsv"),
  "utf8",
).split("\n");

/** Opens a stop of the Italian path, whatever comes before it. */
async function openStop(page: Page, unit: string, stop: number): Promise<string> {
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
  await expect(page.getByLabel("Type the text here")).toBeFocused();
  return (await page.locator("#text").textContent()) ?? "";
}

test("a teacher finds names that everybody knows, and no key alone for two minutes", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "only Chromium accepts keys of another layout");
  await page.addInitScript(() => sessionStorage.setItem("battuta:later", "1"));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const people = await openStop(page, "it.people", 1);
  const names = people.match(/\p{Lu}\p{L}+/gu) ?? [];
  expect(names.length).toBeGreaterThan(5);
  for (const name of names) expect(NAMES).toContain(name);

  const keyboard = await ItalianKeyboard.connect(page);
  await keyboard.type(people);
  await expect(page.getByLabel("Type the text here")).toHaveCount(0);

  // One finger is not left alone with one key for two minutes.
  const quotes = await openStop(page, "it.quotes", 1);
  expect(quotes).toMatch(/"/u);
  expect(quotes.match(/\p{L}/gu)?.length ?? 0).toBeGreaterThan(quotes.length / 5);

  // `è` and `é` are the same key: they stand among letters of the other fingers.
  const accents = await openStop(page, "it.e-accents", 1);
  expect(accents).toMatch(/[èé]/u);
  expect(accents.match(/[fjdkslagh]/gu)?.length ?? 0).toBeGreaterThan(accents.length / 5);
});
