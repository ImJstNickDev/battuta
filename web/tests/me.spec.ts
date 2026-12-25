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
    page.getByText("Do 2 more exercises with new texts to measure your speed."),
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
  await expect(page.getByRole("button", { name: /to replay/ })).toBeVisible();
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

test("before there is a speed, the first exercises are the steps to it", async ({ page }) => {
  // Otherwise the first visit comes before everything else.
  await page.addInitScript(() => sessionStorage.setItem("battuta:later", "1"));
  await page.goto(`${process.env["BATTUTA_LOOK_URL"]}/me?as=nobody`);
  const steps = page.getByRole("main").getByRole("listitem");
  await expect(steps.filter({ hasText: /^Exercise \d$/u }).first()).toBeVisible();
  await expect(steps.filter({ hasText: "Your speed" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Press space/u })).toBeInViewport({ ratio: 1 });
});

test("a key opens its numbers, and the slow words can be trained at once", async ({ page }) => {
  await page.goto(`${process.env["BATTUTA_LOOK_URL"]}/me/about/keys?as=rich`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Slowest keys?: h/);
  const chosen = page.locator('button[aria-pressed="true"]');
  await expect(chosen).toHaveText(/^h: \d+ keys a minute/);
  await page.keyboard.press("e");
  await expect(page.getByRole("heading", { level: 2, name: "e", exact: true })).toBeVisible();
  await expect(page.getByText(/times in your texts\./)).toBeVisible();
  // A key that is as quick as the others costs nothing.
  await expect(page.locator("main")).not.toHaveText(/As long as a normal key\.\s+It costs/);
  await page.getByRole("button", { name: /^n: / }).click();
  await expect(chosen).toHaveText(/^n: /);
  await page.keyboard.press("ArrowRight");
  await expect(chosen).toHaveText(/^m: /);
  await expect(chosen).toBeFocused();

  const subject = (name: string) => page.getByRole("link", { name, exact: true }).last().click();
  await subject("Speed");
  await expect(page.getByText(/^With the wrong keys too: \d+ words a minute\.$/)).toBeVisible();
  await subject("Mistakes");
  await expect(page.getByText(/^A mistake costs you [\d.]+ seconds/)).toBeVisible();
  await subject("Practice time");
  await expect(page.getByRole("heading", { name: /^\d+ keys learnt out of 47$/ })).toBeVisible();
  await expect(page.locator("main")).not.toHaveText(/NaN|undefined|Infinity/);

  await subject("Slow words");
  const title = await page.getByRole("heading", { level: 1 }).textContent();
  const [word = ""] = /(?<=: )\p{L}+/u.exec(title ?? "") ?? [];
  await page.getByRole("link", { name: "Practise it" }).first().click();
  await expect(page.locator("#text")).toHaveText(new RegExp(String.raw`\b${word}\b`, "iu"));
});

test("whoever has one hand sees the numbers of that hand only", async ({ page }) => {
  await page.goto(`${process.env["BATTUTA_LOOK_URL"]}/settings/play?as=twentieth`);
  for (const name of ["little", "ring", "middle", "index"])
    await page.getByRole("checkbox", { name: `left ${name} finger` }).uncheck();
  // Read again, the page would have forgotten the choice.
  await page.locator('header a[href="/me"]').click();
  const subject = (name: string) => page.getByRole("link", { name, exact: true }).last().click();
  await subject("Keys");
  await expect(page.getByRole("heading", { name: "Rows", exact: true })).toBeVisible();
  await expect(page.getByText("Left hand", { exact: true })).toBeHidden();
  await subject("Fingers");
  await expect(page.getByRole("group", { name: "Fingers" }).getByRole("button")).toHaveCount(4);
  await expect(page.locator(".hand.in")).toHaveCount(1);
});
