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
  // Only exercises on code since then: they are not what the usual speed rests on.
  const latest = page.getByRole("img", { name: "Ultimi 10 testi nuovi" }).locator("..");
  await expect(latest).toHaveText(/\d+ (?:settembre|ottobre|novembre)$/u);
  await open(page, "Coppie lente");
  await expect(
    page.getByText(/^Le tue coppie lente in due settimane: \+\d+% di velocità con gli esercizi/u),
  ).toBeVisible();
});

test("what is chosen has its own numbers, and nothing of what was chosen before", async ({
  page,
}) => {
  await openAs(page, "twentieth");
  await expect(title(page)).toHaveText(/^\d+ parole al minuto$/u);
  const usual = (await title(page).textContent()) ?? "";
  await open(page, "Tempo perso");
  const lost = /^Scrivi \d+ secondi su 60$/u;
  const kind = (name: string) => page.getByRole("radio", { name, exact: true }).check();
  await page.getByRole("button", { name: "Cambia" }).click();
  await kind("Parole");
  await expect(title(page)).toHaveText(lost);

  // From here on the logs come from the server, and it takes its time.
  await page.evaluate(async () => {
    const state = "/src/state/app.svelte.ts";
    const { app } = await import(state);
    const arrived = new Promise((resolve) => addEventListener("logs", resolve));
    const strokes = app.strokes.bind(app);
    app.strokes = (run: string) => arrived.then(() => strokes(run));
  });
  await kind("Tasti");
  const main = page.getByRole("main");
  await expect(main.getByText("Un attimo", { exact: true })).toBeVisible();
  await expect(main).not.toHaveText(/Il server non risponde|\d+ secondi/u);
  await page.evaluate(() => dispatchEvent(new Event("logs")));
  await expect(title(page)).toHaveText(lost);

  await kind("Giochi");
  await expect(main.getByText("I giochi non contano per la velocità.")).toBeVisible();
  // The first page has no filter: it says the same as before.
  await open(page, "I tuoi progressi");
  await expect(title(page)).toHaveText(usual);
});

test("a language that is not on this device yet comes when the network is back", async ({
  page,
}) => {
  await openAs(page, "sixtieth");
  await page.evaluate(async () => {
    const state = "/src/state/app.svelte.ts";
    const { app } = await import(state);
    const text = "the cat sleeps on the red sofa";
    const strokes = Array.from(text, (key, index) => ({ key, at: index * 200, hold: 60 }));
    const { layout } = app.settings;
    const run = { language: "en", layout, lines: [text], glue: " ", manner: "flow" };
    await app.finish({ ...run, place: "test:60s.sentences", strokes, at: Date.now() });
    const courseIn = app.courseIn.bind(app);
    let away = true;
    app.courseIn = (language: string) =>
      away && language === "en" ? Promise.reject(new Error("offline")) : courseIn(language);
    app.online = false;
    addEventListener("network", () => {
      away = false;
      app.online = true;
    });
  });
  await open(page, "Errori");
  await page.getByRole("button", { name: "Cambia" }).click();
  await page.getByRole("radio", { name: "English" }).check();
  await expect(page.getByRole("main").getByText("Un attimo", { exact: true })).toBeVisible();
  await page.evaluate(() => dispatchEvent(new Event("network")));
  await expect(title(page)).toHaveText("Nessun errore");
});

test("a page says which exercises its numbers come from, and never none", async ({ page }) => {
  await openAs(page, "sixtieth");
  await open(page, "Parole lente");
  await expect(page.getByText(/^Calcolato sugli ultimi \d+ testi\.$/u)).toBeVisible();
  // Its title counts all of the exercises.
  await open(page, "Errori");
  const mistakes = /^Un errore ogni \d+ lettere$/u;
  await expect(title(page)).toHaveText(mistakes);
  await expect(
    page.getByText(/^I tipi di errore vengono dagli ultimi \d+ esercizi\.$/u),
  ).toBeVisible();

  await page.evaluate(async () => {
    const state = "/src/state/app.svelte.ts";
    const { app } = await import(state);
    await app.erase("keys", Date.now());
  });
  await expect(page.getByText("Hai cancellato i tempi dei tasti più vecchi.")).toBeVisible();
  await expect(title(page)).toHaveText(mistakes);
  await expect(page.getByRole("main")).not.toHaveText(/ultimi \d+ esercizi/u);
});

test("how much somebody looks at the keys can be tried at any time", async ({ page }) => {
  await openAs(page, "sixtieth");
  await page.getByRole("banner").getByRole("link", { name: "Libero" }).click();
  const lines: string[] = [];
  /** The last keys come one by one: what comes after the line is there in the meantime. */
  const copy = async (delay: number, end: (last: string) => string) => {
    await expect(page.getByLabel("Scrivi qui la riga")).toBeFocused();
    const line = (await page.locator("#line").textContent()) ?? "";
    lines.push(line);
    await page.keyboard.type(line.slice(0, -1), { delay });
    await page.keyboard.type(end(line.slice(-1)), { delay: 400 });
  };
  await page.getByRole("link", { name: "Prova con le mani coperte" }).click();
  // One letter too many: the line is over before its last key, which is not for the next one.
  await copy(0, (last) => `x${last}`);
  await expect(title(page)).toHaveText("Adesso senza guardare i tasti");
  await expect(page.locator(".wrong, .slipped")).toHaveCount(0);
  // Many people end a line with Enter, before they have seen what it says.
  await copy(30, (last) => `${last}\n`);
  await expect(title(page)).toBeFocused();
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
  // Whoever cannot see their hands makes other mistakes: those of the last line are not told here.
  await open(page, "Errori");
  await expect(title(page)).toHaveText("Nessun errore");
  await expect(page.getByRole("main")).not.toHaveText(/invece di/u);
});

test("a key says what is still missing to measure its speed", async ({ page }) => {
  await openAs(page, "sixtieth");
  await open(page, "Tasti");
  // Typed often, but as `!`, and at the start of the words: neither says how long the key takes.
  await page.getByRole("button", { name: /^1:/u }).click();
  await expect(page.getByText(/^Ancora \d+ volte senza Maiusc/u)).toBeVisible();
  await page.getByRole("button", { name: /^q:/u }).click();
  await expect(page.getByText(/^Ancora \d+ volte dopo un’altra lettera/u)).toBeVisible();
});

/** The `w` was typed three months ago, and never since. */
const leaveOut = (page: Page): Promise<void> =>
  page.evaluate(async () => {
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

test("a key that was not typed for weeks comes back in the next exercise", async ({ page }) => {
  await openAs(page, "sixtieth");
  await leaveOut(page);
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
  await expect(page.getByText(/^Da ripassare: w/u).last()).toBeVisible();
  await expect(page.locator("#text")).toHaveText(/^.{0,40}w/u);
});

test("after the path come whole texts, and no key is promised", async ({ page }) => {
  await openAs(page, "finished");
  await leaveOut(page);
  await open(page, "Tasti");
  await page.getByRole("button", { name: /^w:/u }).click();
  await expect(page.getByText(/^Non lo scrivi dal(?: |l’)\d+ \p{L}+\./u)).toBeVisible();
  await expect(page.getByText(/^Da ripassare/u)).toHaveCount(0);
});
