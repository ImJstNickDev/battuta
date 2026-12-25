import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Page, expect, test } from "@playwright/test";

// The path is put behind by hand: only the app during development lets us.
test.use({ baseURL: process.env["BATTUTA_LOOK_URL"] ?? "" });

/** The letters to colleagues as they are written, each from its greeting to its signature. */
const LETTERS = readFileSync(
  join(import.meta.dirname, "../../content/languages/en/branches/office.txt"),
  "utf8",
)
  .split(/^# .*\n/mu)
  .slice(1, 12)
  .map((letter) => letter.trim().replaceAll("\n", " "));

/**
 * Types a stop at once, about 90 letters a minute, and opens another. Reading the page again would
 * forget what was typed.
 */
const goPast = (page: Page, stops: { start?: string; done: string; next: string }) =>
  page.evaluate(async ({ start, done, next }) => {
    // Addresses of the page, not files of the tests.
    const [state, exercise] = ["/src/state/app.svelte.ts", "/src/state/exercise.ts"];
    const { app } = await import(state);
    const { exerciseAt } = await import(exercise);
    if (start) await app.startAt(start);
    const { text, language } = await exerciseAt(done);
    const { layout } = app.settings;
    const letters: string[] = Array.from(text.lines.join(text.glue));
    const strokes = letters.map((key, index) => ({ key, at: index * 650, hold: 80 }));
    const typed = {
      place: done,
      language,
      layout,
      ...text,
      manner: "stop",
      strokes,
      at: Date.now(),
    };
    await app.finish(typed);
    history.pushState(null, "", `/type/${next}`);
    dispatchEvent(new PopStateEvent("popstate"));
  }, stops);

async function textIn(page: Page): Promise<string> {
  await expect(page.getByLabel("Type the text here")).toBeFocused();
  return (await page.locator("#text").textContent()) ?? "";
}

test("a letter begins with its greeting, and goes on at the next text down to its signature", async ({
  page,
}) => {
  await page.addInitScript(() => sessionStorage.setItem("battuta:later", "1"));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await goPast(page, {
    start: "en.page",
    done: "stop:en.page.challenge",
    next: "stop:en.office.messages.1",
  });
  const first = await textIn(page);
  const letter = LETTERS.find((one) => one.startsWith(first)) ?? "";
  expect(letter, first).not.toBe("");
  await page.keyboard.type(first);
  await expect(page.getByLabel("Type the text here")).toHaveCount(0);

  // Between two texts there is a sprint.
  await goPast(page, { done: "stop:en.office.messages.2", next: "stop:en.office.messages.3" });
  const next = await textIn(page);
  expect(`${first} ${next}`.startsWith(letter), next).toBe(true);
});
