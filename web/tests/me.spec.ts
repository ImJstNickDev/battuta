import { expect, test } from "@playwright/test";

test("what was typed can be looked at again, key by key", async ({ page }) => {
  await page.route("**/api/**", (route) => route.abort());
  await page.goto("/type/stop:en.fj.1");
  await expect(page.getByLabel("Type the text here")).toBeFocused();
  const text = (await page.locator("#text").textContent()) ?? "";
  // Two mistakes, the first one among the first letters.
  await page.keyboard.type(`${text.slice(0, 2)}q${text.slice(2, 12)}q${text.slice(12)}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("First stop!");

  await page.goto("/me");
  await expect(
    page.getByText("2 more exercises with new texts to measure your speed."),
  ).toBeVisible();
  await page.locator('a[href="/me/about/runs"]').first().click();
  await page.locator('a[href^="/me/0"]').click();
  await expect(page.getByText("2 mistakes.")).toBeVisible();
  // Nearer to the start than the seconds that the jump goes back.
  await page.getByRole("button", { name: "Next mistake" }).click();
  await expect(page.getByRole("button", { name: /to stop/ })).toBeVisible();
  // The mouse was on another button: the space bar does what the large one says all the same.
  await expect(page.getByRole("button", { name: "Next mistake" })).not.toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: /to watch/ })).toBeVisible();
  await page.getByRole("slider").focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: /to stop/ })).toBeVisible();
});

test("without a run, says what is missing", async ({ page }) => {
  await page.route("**/api/**", (route) => route.abort());
  await page.goto("/me");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("main")).not.toHaveText(/NaN|undefined|Infinity/);
  await expect(page.locator('a[href="/me/about/speed"]')).toHaveCount(0);
});
