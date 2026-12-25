import type { Page } from "@playwright/test";
import { expect, noServer, test, textOf, title } from "./app.ts";

test.use({ locale: "it-IT" });

/** Presses the space bar of the page, which takes no notice of the keyboard for a moment. */
const goOn = (page: Page) => page.getByRole("button", { name: /^Premi spazio/ }).click();

test("after the last challenge the way divides, and code is made of code", async ({ page }) => {
  await noServer(page);
  // Whoever knows it all can take the last challenge at once.
  await page.goto("/type/skip:it.page");
  await expect(page.locator("html")).toHaveAttribute("lang", "it");
  await page.keyboard.type(await textOf(page));

  // Nobody reaches the end of the path without being told.
  await expect(title(page)).toHaveText("Sfida vinta!");
  await expect(page.getByText("Scegli un ramo")).toBeVisible();
  await goOn(page);
  await expect(title(page)).toHaveText("Hai finito il percorso!");
  // The day and the points have their say, and then comes the choice.
  const branch = page.getByRole("button", { name: "JavaScript", exact: true });
  await expect(async () => {
    if (!(await branch.isVisible())) await goOn(page);
    await expect(branch).toBeVisible({ timeout: 500 });
  }).toPass();
  await branch.click();
  await expect(title(page)).toHaveText("I segni di JavaScript");

  // The signs come in the groups in which one meets them.
  await goOn(page);
  expect(await textOf(page)).toMatch(/\{\}|\(\)|=>/);

  // Whoever knows the signs already proves it on whole pieces of code.
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Lo so già" }).click();
  await page.getByRole("button", { name: "Salta questa unità" }).click();
  await expect(title(page)).toHaveText("Sfida");
  // An empty line stands between two pieces. Tab, where a line is indented, does nothing.
  const [piece = "", after = ""] = (await textOf(page)).split("\n\n");
  expect(after).not.toBe("");
  expect(piece).toMatch(/\n {2}/);
  for (const line of `${piece}\n`.split("\n")) {
    if (line.startsWith(" ")) await page.keyboard.press("Tab");
    await page.keyboard.type(`${line.trim()}\n`);
  }
  await page.keyboard.type(after.charAt(0));
  await expect(page.getByLabel("Scrivi qui il testo")).toBeFocused();
  await expect(page.getByText(/^Hai premuto/)).toHaveCount(0);
});
