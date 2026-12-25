import type { Page } from "@playwright/test";
import { expect, lookTest as test, title } from "./app.ts";

// People who do not exist are only in the app during development.
test.use({ locale: "it-IT" });

const pairs = (page: Page) =>
  page.getByRole("list", { name: "Coppie lente" }).getByRole("listitem");
const LEFT = /^Battuta non la allena fino al/u;

/** Another load of the page would forget what these people do. */
async function openAs(page: Page, who: string, day?: string): Promise<void> {
  // With half of the pairs left out by the day, a day of their own makes them the same for ever.
  if (day) await page.clock.setFixedTime(new Date(`${day}T18:00:00Z`));
  await page.goto(`/?as=${who}`);
  await expect(page.getByRole("banner").getByText("Marta")).toBeVisible();
  await page.getByRole("link", { name: /^Marta/u }).click();
}

const open = (page: Page, name: string) =>
  page.getByRole("main").getByRole("link", { name, exact: true }).first().click();

test("half of the slow pairs has no exercises, until somebody wants all of them", async ({
  page,
}) => {
  await openAs(page, "sixtieth", "2026-12-25");
  await open(page, "Coppie lente");
  await expect(page.getByText(/^Metà delle coppie lente resta due settimane/u)).toBeVisible();
  await expect(pairs(page).getByText(LEFT).first()).toBeVisible();
  // Whoever wants one of them anyway only has to ask.
  await expect(pairs(page).getByRole("link", { name: /^Allenala/u })).toHaveCount(
    await pairs(page).count(),
  );

  await page.getByRole("link", { name: "Cambia nelle impostazioni" }).click();
  await page
    .getByRole("radiogroup", { name: "Vuoi sapere se gli esercizi funzionano?" })
    .getByRole("radio", { name: "No" })
    .check();
  await page.getByRole("link", { name: /^Marta/u }).click();
  await open(page, "Coppie lente");
  await expect(pairs(page).first()).toBeVisible();
  await expect(pairs(page).getByText(LEFT)).toHaveCount(0);
  await expect(page.getByText(/^Metà delle coppie lente/u)).toHaveCount(0);
});

test("after some months the page says how much the exercises help", async ({ page }) => {
  await openAs(page, "measured", "2026-12-25");
  await open(page, "Coppie lente");
  await expect(
    page.getByText(/^Le tue coppie lente in due settimane: \+\d+% di velocità con gli esercizi/u),
  ).toBeVisible();
});

test("how much somebody looks at the keys can be tried at any time", async ({ page }) => {
  await openAs(page, "sixtieth");
  await page.getByRole("banner").getByRole("link", { name: "Libero" }).click();
  const lines: string[] = [];
  const copy = async (delay: number) => {
    await expect(page.getByLabel("Scrivi qui la riga")).toBeFocused();
    lines.push((await page.locator("#line").textContent()) ?? "");
    await page.keyboard.type(lines.at(-1) ?? "", { delay });
  };
  await page.getByRole("link", { name: "Prova con le mani coperte" }).click();
  await copy(0);
  await expect(title(page)).toHaveText("Adesso senza guardare i tasti");
  await copy(30);
  await expect(title(page)).toHaveText(/^Ti resta (?:il |l’)\d+% della velocità$/u);
  expect(new Set(lines).size).toBe(2);

  await page.getByRole("link", { name: /^Marta/u }).click();
  await open(page, "Velocità");
  await expect(
    page.getByRole("heading", { name: /^Con le mani coperte: \d+% della velocità$/u }),
  ).toBeVisible();
});

test("two lines are enough to say it, and a line gone wrong says nothing", async ({ page }) => {
  await openAs(page, "first");
  await page.evaluate(async () => {
    // Addresses of the page, not files of the tests.
    const [state, router] = ["/src/state/app.svelte.ts", "/src/app/router.svelte.ts"];
    const [{ app }, { go }] = await Promise.all([import(state), import(router)]);
    app.runs = [];
    const line = (place: string, pace: number, wrong = false) => {
      const text = "il gatto dorme sul divano rosso e sogna il mare";
      const strokes = Array.from(text, (key, index) => ({
        key: wrong && index % 2 ? "q" : key,
        at: index * pace,
        hold: 60,
      }));
      const { language, layout } = app.settings;
      const more = { language, layout, lines: [text], glue: " ", manner: "flow" };
      return app.finish({ ...more, place, strokes, at: Date.now() });
    };
    await line("start:it", 200);
    await line("start:it.covered", 400);
    await line("start:it", 200);
    await line("start:it.covered", 250);
    await line("start:it", 200);
    await line("start:it.covered", 100, true);
    go("/me/about/speed");
  });
  await expect(title(page)).toHaveText("Velocità");
  await expect(
    page.getByRole("heading", { name: "Con le mani coperte: 80% della velocità" }),
  ).toBeVisible();
  await expect(page.getByText("La prima volta: 50%.")).toBeVisible();
});

test("a key that was not typed for weeks comes back in the next exercise", async ({ page }) => {
  await openAs(page, "sixtieth");
  await page.evaluate(async () => {
    // An address of the page, not a file of the tests.
    const state = "/src/state/app.svelte.ts";
    const { app } = await import(state);
    const text = "web weekend wafer wow";
    const strokes = Array.from(text, (key, index) => ({ key, at: index * 300, hold: 80 }));
    const at = Date.now() - 90 * 86_400_000;
    const { language, layout } = app.settings;
    const old = { place: "stop:it.fj.1", language, layout, lines: [text], glue: " " };
    await app.finish({ ...old, manner: "stop", strokes, at });
    // Nobody has met it since then.
    app.runs = app.runs.filter(
      ({ at: when, lines }: { at: number; lines: string[] }) =>
        when === at || !/w/iu.test(lines.join()),
    );
  });
  await open(page, "Tasti");
  await expect(page.getByText(/^Da ripassare nei prossimi esercizi: w/u)).toBeVisible();
  await page.getByRole("button", { name: /^w:/u }).click();
  await expect(page.getByText(/^Non lo scrivi dal(?: |l’)\d+ \p{L}+\./u)).toBeVisible();

  await page.evaluate(async () => {
    const router = "/src/app/router.svelte.ts";
    const { go } = await import(router);
    go("/type/stop:it.common-400.1");
  });
  // Who listens hears it with the text too.
  await expect(page.getByText(/^Non scrivi da un po’: w/u).last()).toBeVisible();
  await expect(page.locator("#text")).toHaveText(/^.{0,40}w/u);
});
