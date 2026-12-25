import { type Page, expect, test } from "@playwright/test";

// People with weeks behind them: only the app during development has them.
test.use({ baseURL: process.env["BATTUTA_LOOK_URL"] ?? "", locale: "it-IT" });

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const header = (page: Page) => page.getByRole("banner");

/** Opens the app as one of those people. Another load of the page would forget what they do. */
async function openAs(page: Page, who: string): Promise<void> {
  await page.goto(`/?as=${who}`);
  await expect(header(page).getByText("Marta")).toBeVisible();
}

/** Opens a stop, or the next challenge that teaches new keys after doing the stops before it. */
async function open(page: Page, chosen = ""): Promise<void> {
  await page.evaluate(async (wanted) => {
    // Addresses of the page, not files of the tests.
    const [state, exercise, router] = [
      "/src/state/app.svelte.ts",
      "/src/state/exercise.ts",
      "/src/app/router.svelte.ts",
    ];
    const [{ app }, { exerciseAt }, { go }] = await Promise.all([
      import(state),
      import(exercise),
      import(router),
    ]);
    if (wanted) return go(`/type/${wanted}`);
    for (;;) {
      const { place, stop } = app.path.stopsOf(app.path.unit)[app.path.at];
      if (stop.kind === "challenge" && app.path.unit.keys.length > 0) return go(`/type/${place}`);
      const { text } = await exerciseAt(place);
      const letters: string[] = Array.from(text.lines.join(text.glue));
      const strokes = letters.map((key, index) => ({ key, at: index * 300, hold: 80 }));
      await app.finish({ place, ...text, manner: "stop", strokes, at: Date.now() });
    }
  }, chosen);
  await expect(page.getByLabel("Scrivi qui il testo")).toBeFocused();
}

/** The space bar counts only once the page is still: a click waits for that by itself. */
const goOn = (page: Page) =>
  page.getByRole("button", { name: "Premi spazio per continuare" }).click();

async function typeIt(page: Page): Promise<void> {
  await page.keyboard.type((await page.locator("#text").textContent()) ?? "");
  await expect(page.getByText(/^Traguardo/u).first()).toBeVisible();
}

test("a challenge says what its keys are worth, and the level can be hidden", async ({ page }) => {
  await openAs(page, "twentieth");
  await expect(header(page)).toContainText("livello");
  await open(page);
  await typeIt(page);
  await expect(title(page)).toHaveText("Sfida vinta!");
  await expect(
    page.getByText(/^Sai scrivere \d+ delle 1\.?000 parole più usate, prima erano \d+\.$/u),
  ).toBeVisible();
  await expect(page.getByText(/^Livello \d+/u)).toBeVisible();

  await page.keyboard.press("Escape");
  await header(page).getByRole("link", { name: "Impostazioni" }).click();
  await page.getByRole("link", { name: "Aspetto" }).click();
  await page
    .getByRole("radiogroup", { name: "Vuoi vedere il tuo livello?" })
    .getByRole("radio", { name: "No" })
    .check();
  await expect(header(page)).not.toContainText("livello");
  // The points stay: they buy things.
  await expect(header(page)).toContainText("punti");
  await open(page, "stop:it.fj.1");
  await typeIt(page);
  await expect(page.getByText(/^Livello \d+/u)).toHaveCount(0);
});

test("whoever is quick enough hears once to type like this everywhere", async ({ page }) => {
  await openAs(page, "sixtieth");
  await open(page, "stop:it.fj.1");
  await typeIt(page);
  await goOn(page);
  await expect(title(page)).toHaveText("Scrivi così anche altrove");
  await open(page, "stop:it.fj.2");
  await typeIt(page);
  await goOn(page);
  // What comes next can be a text or a game.
  await expect(page.getByRole("button", { name: "Esc per uscire" })).toBeVisible();
});

test("half of the slow pairs has no exercises, until somebody wants all of them", async ({
  page,
}) => {
  await openAs(page, "sixtieth");
  await page.getByRole("link", { name: /^Marta/u }).click();
  await page.getByRole("link", { name: "Coppie lente", exact: true }).click();
  const pairs = page.getByRole("list", { name: "Coppie lente" }).getByRole("listitem");
  await expect(pairs.filter({ hasText: "Senza esercizi fino al" }).first()).toBeVisible();
  await expect(pairs.getByRole("link", { name: /^Allenala/u }).first()).toBeVisible();
  await expect(page.getByText(/^Manca(?:no)? /u)).toBeVisible();

  await page.getByRole("link", { name: "Cambia nelle impostazioni" }).click();
  await page
    .getByRole("radiogroup", { name: "Vuoi sapere se gli esercizi funzionano?" })
    .getByRole("radio", { name: "No" })
    .check();
  await page.getByRole("link", { name: /^Marta/u }).click();
  await page.getByRole("link", { name: "Coppie lente", exact: true }).click();
  await expect(pairs.getByRole("link", { name: /^Allenala/u }).first()).toBeVisible();
  await expect(pairs.filter({ hasNotText: "Allenala" })).toHaveCount(0);
});

test("how much somebody looks at the keys can be tried again", async ({ page }) => {
  await openAs(page, "sixtieth");
  await page.getByRole("link", { name: /^Marta/u }).click();
  // The header has another page with this name.
  await page.getByRole("main").getByRole("link", { name: "Velocità", exact: true }).click();
  const again = page.getByRole("link", { name: "Prova senza guardare i tasti" });
  await expect(again).toBeVisible();
  await page.clock.install();
  await again.click();
  await expect(page.getByLabel("Scrivi qui il testo")).toBeFocused();
  await expect(page.getByText(/coprire le mani/u).first()).toBeVisible();
  await page.keyboard.type((await page.locator("#text").textContent())?.slice(0, 120) ?? "");
  await page.clock.runFor(61_000);
  await expect(page.getByText(/^Senza coprire le mani ne fai \d+\.$/u)).toBeVisible();
});
