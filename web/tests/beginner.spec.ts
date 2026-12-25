import type { Page } from "@playwright/test";
import { expect, PASSWORD, test } from "./installation.ts";
import { sayNoKeyboard } from "./italian-keyboard.ts";

test.use({ locale: "it-IT" });

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const text = async (page: Page) => {
  await expect(page.locator("#text")).not.toBeEmpty();
  return (await page.locator("#text").textContent()) ?? "";
};

test("whoever installs it climbs from the first question to the second day of typing", async ({
  page,
  installation,
}) => {
  let now = new Date("2026-12-23T19:00:00");
  await page.clock.install({ time: now });
  await sayNoKeyboard(page);
  // The server lives on the same days: otherwise the clock of the page would be wrong.
  await page.route("**/api/info", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), now: now.getTime() } });
  });
  await page.goto(`${installation.address}/setup#${installation.token}`);
  await expect(page.getByRole("textbox", { name: "Nome" })).toBeFocused();
  await page.keyboard.type("Rosa");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Password", { exact: true })).toBeFocused();
  await page.keyboard.type(PASSWORD);
  await page.keyboard.press("Enter");
  // Enter goes on here too, although the page asks for the space bar.
  await expect(title(page)).toHaveText("In che lingua vuoi Battuta?");
  await page.keyboard.press("Enter");

  // Not the same question twice: this one is about what to type.
  await expect(title(page)).toHaveText("In che lingua vuoi scrivere?");
  await page.keyboard.press("Space");
  await expect(title(page)).toHaveText("Premi il tasto a destra della L");
  for (const key of ["Semicolon", "Quote", "Enter"]) await page.keyboard.press(key);
  await expect(title(page)).toHaveText(/^Sui tasti c’è scritto/u);
  await page.keyboard.press("Space");
  await expect(title(page)).toHaveText("Come scrivi adesso?");
  await page.keyboard.press("Space");
  await expect(title(page)).toHaveText("Metti gli indici su F e J");
  await page.keyboard.press("f");
  await expect(title(page)).toHaveText("Adesso premi J");
  await page.keyboard.press("j");

  // A wrong key holds the ball, and says which one goes there.
  await expect(page).toHaveURL(/\/type\/stop:it\.fj\.1$/u);
  const first = await text(page);
  await page.keyboard.press("g");
  await expect(page.getByText("Hai premuto la g, qui serve la f.", { exact: true })).toBeVisible();
  // Caps Lock is beside the A: with it on no letter is right, and the page says why.
  const release = (modifierCapsLock: boolean) =>
    page.locator("textarea").dispatchEvent("keyup", { key: "F", code: "KeyF", modifierCapsLock });
  await release(true);
  await expect(page.getByText("Il blocco maiuscole è acceso.").first()).toBeVisible();
  await release(false);
  await expect(page.getByText("Hai premuto la g, qui serve la f.", { exact: true })).toBeVisible();
  await page.keyboard.type(first);
  await expect(title(page)).toHaveText("Prima tappa!");
  await page.clock.runFor(3000);
  await page.keyboard.press("Space");
  await expect(title(page)).toHaveText("Primo giorno!");

  // The days before the first one were not missed: the week begins today.
  await page.goto(installation.address);
  const week = page.locator(".week").getByRole("listitem");
  await expect(week).toHaveCount(5);
  await expect(week.first()).toContainText("oggi");
  await expect(week.first()).toContainText("fatto");

  now = new Date("2026-12-24T19:00:00");
  await page.clock.setSystemTime(now);
  await page.reload();
  await expect(week.nth(0)).toContainText("fatto");
  await expect(week.nth(1)).toContainText("oggi");
});
