import { expect, lookAround, lookTest, noServer, test, textOf, title } from "./app.ts";

test("what was typed can be looked at again, key by key", async ({ page }) => {
  await noServer(page);
  await page.goto("/type/stop:en.fj.1");
  await expect(page.locator("#intro")).toHaveText(/F and J/);
  const text = await textOf(page);
  // Two mistakes, the first one among the first letters.
  await page.keyboard.type(`${text.slice(0, 2)}q${text.slice(2, 12)}q${text.slice(12)}`);
  await expect(title(page)).toHaveText("First stop!");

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
  await noServer(page);
  await page.goto("/me");
  await expect(title(page)).toBeVisible();
  await expect(page.locator("main")).not.toHaveText(/NaN|undefined|Infinity/);
  await expect(page.locator('a[href="/me/about/speed"]')).toHaveCount(0);
});

lookTest("before there is a speed, the first exercises are the steps to it", async ({ page }) => {
  // Otherwise the first visit comes before everything else.
  await lookAround(page);
  await page.goto("/me?as=nobody");
  const steps = page.getByRole("main").getByRole("listitem");
  await expect(steps.filter({ hasText: /^Exercise \d$/u }).first()).toBeVisible();
  await expect(steps.filter({ hasText: "Your speed" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Press space/u })).toBeInViewport({ ratio: 1 });
  await page.goto("/me/about/language");
  await expect(page.getByText(/With a and “;” you could type \d+\.$/u)).toBeVisible();
});

lookTest("a key opens its numbers, and the slow words can be trained at once", async ({ page }) => {
  await page.goto("/me/about/keys?as=rich");
  await expect(title(page)).toHaveText(/^Slowest keys?: h/);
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
  // How many times are still missing nobody can say: the first letter of a word has no time, and
  // only the latest texts count.
  await page.locator("button.early:not(.new)").first().click();
  await expect(page.getByText("Speed not measured yet.")).toBeVisible();

  const subject = (name: string) => page.getByRole("link", { name, exact: true }).last().click();
  await subject("Speed");
  await expect(page.getByText(/^With the wrong keys too: \d+ words a minute\.$/)).toBeVisible();
  await subject("Mistakes");
  await expect(page.getByText(/^A mistake costs you [\d.]+ seconds/)).toBeVisible();
  await subject("Practice time");
  await expect(page.getByRole("heading", { name: /^\d+ keys learned out of 47$/ })).toBeVisible();
  await expect(page.locator("main")).not.toHaveText(/NaN|undefined|Infinity/);

  await subject("Slow pairs");
  await page.getByRole("link", { name: "Change it in the settings" }).click();
  // The question that it is about, and not the first of its page.
  const question = page.getByRole("radiogroup", {
    name: "Do you want to know if the exercises work?",
  });
  await expect(question).toBeInViewport();
  await expect(question.getByRole("radio", { name: "Yes" })).toBeFocused();
  await page.goBack();

  await subject("Slow words");
  const said = await title(page).textContent();
  const [word = ""] = /(?<=: )\p{L}+/u.exec(said ?? "") ?? [];
  await page.getByRole("link", { name: "Practice it" }).first().click();
  await expect(page.locator("#text")).toHaveText(new RegExp(String.raw`\b${word}\b`, "iu"));
});

lookTest("whoever has one hand sees the numbers of that hand only", async ({ page }) => {
  await page.goto("/settings/play?as=twentieth");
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
