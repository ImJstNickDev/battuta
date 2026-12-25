import { type Page, expect, test } from "@playwright/test";

// Weeks of typing are put into the browser by hand: only the app during development lets us.
test.use({ baseURL: process.env["BATTUTA_LOOK_URL"] ?? "", locale: "it-IT" });

/** Does the stops before the challenge that is next, or some, and tells the place of what is next. */
async function goOn(page: Page, most = 99): Promise<string> {
  // Without the questions of the first visit.
  await page.addInitScript(() => sessionStorage.setItem("battuta:later", "1"));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("F e J");
  return page.evaluate(async (left) => {
    // Addresses of the page, not files of the tests.
    const [state, exercise] = ["/src/state/app.svelte.ts", "/src/state/exercise.ts"];
    const { app } = await import(state);
    const { exerciseAt } = await import(exercise);
    for (let done = 0; ; done++) {
      const { place, stop } = app.path.stopsOf(app.path.unit)[app.path.at];
      if (stop.kind === "challenge" || done === left) return place;
      const { text, language } = await exerciseAt(place);
      const { layout } = app.settings;
      const letters: string[] = Array.from(text.lines.join(text.glue));
      const strokes = letters.map((key, index) => ({ key, at: index * 200, hold: 80 }));
      await app.finish({
        place,
        language,
        layout,
        ...text,
        manner: "stop",
        strokes,
        at: Date.now(),
      });
    }
  }, most);
}

/** Types what is on the screen, with a wrong key before one letter in eight. */
async function typeBadly(page: Page): Promise<void> {
  const text = (await page.locator("#text").textContent()) ?? "";
  await page.keyboard.type(text.replaceAll(/(.{7})(.)/gu, "$1#$2"));
}

test("a challenge that is lost asks for less the next time, and never the same text", async ({
  page,
}) => {
  const place = await goOn(page);
  await page.goto(`/type/${place}`);
  await expect(page.getByLabel("Scrivi qui il testo")).toBeFocused();
  await expect(page.locator("#intro")).toHaveText(/90 lettere giuste su 100/);
  const first = await page.locator("#text").textContent();
  await typeBadly(page);
  await expect(page.getByText(/ne servivano 90.*Adesso ne bastano 88/)).toBeVisible();
  // One limit is enough: what the star for precision needs is another number.
  await expect(page.getByRole("listitem").filter({ hasText: "Precisione" })).not.toContainText(
    "ne servono",
  );
  await page.getByRole("button", { name: "Premi spazio per riprovare" }).click();
  await expect(page.locator("#intro")).toHaveText(/88 lettere giuste su 100/);
  expect(await page.locator("#text").textContent()).not.toBe(first);
});

test("the path goes on by itself when stops arrive from another device", async ({ page }) => {
  const place = await goOn(page, 2);
  const now = page.locator("[aria-current=step]");
  await expect(now).toContainText("A tempo");
  await page.keyboard.press("Space");
  await expect(page).toHaveURL(`/type/${place}`);
});
