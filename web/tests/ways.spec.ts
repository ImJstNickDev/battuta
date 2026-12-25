import { type Page, expect, test } from "@playwright/test";

// From the page of a unit to the whole path, to the branches, and back.
test.use({ baseURL: process.env["BATTUTA_LOOK_URL"] ?? "" });

const title = (page: Page) => page.getByRole("heading", { level: 1 });

/** The words of the page, and the way of the ball, moment by moment: none of it lies on another. */
const crossed = (page: Page) =>
  page.evaluate(() => {
    const words = [...document.querySelectorAll("main .told :is(h1, a, button, [role=listitem])")];
    const boxes = words.map((one) => one.getBoundingClientRect());
    return [...document.querySelectorAll<SVGPathElement>(".stairs .jumps path")].some((way) => {
      const matrix = way.getScreenCTM()!;
      return Array.from({ length: 41 }, (_, part) =>
        way.getPointAtLength((way.getTotalLength() * part) / 40).matrixTransform(matrix),
      ).some(({ x, y }) =>
        boxes.some(
          ({ left, right, top, bottom }) => x > left && x < right && y > top && y < bottom,
        ),
      );
    });
  });

test("the ball never crosses the words of its page", async ({ page }) => {
  for (const [width, height] of [
    [1440, 900],
    [1366, 650],
    [1920, 970],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/path/en.fj?as=twentieth");
    await expect(page.getByRole("button", { name: "Press space" })).toBeVisible();
    await expect.poll(() => crossed(page)).toBe(false);
  }
});

test("the whole path says where the ball is, and what there is still to win", async ({ page }) => {
  await page.goto("/path?as=sixtieth");
  const here = page.locator("a[aria-current=step]");
  // It is some screens further down.
  await expect(here).toBeInViewport();
  const first = page.getByRole("link", { name: /^F and J/u });
  await expect(first).toContainText(/\d+ of \d+/u);
  await here.click();
  await expect(page.getByRole("button", { name: "Press space to start" })).toBeVisible();
});

test("the space bar goes on with a branch, and one click begins another", async ({ page }) => {
  await page.goto("/branches?as=twentieth");
  // Not yet: it goes back to the stop of today.
  await expect(title(page)).toHaveText("The branches");
  await page.keyboard.press("Space");
  await expect(page).toHaveURL(/\/$/u);

  await page.goto("/branches?as=finished");
  await expect(title(page)).toHaveText("Choose a branch");
  const name = (await page.locator("main h2").first().textContent()) ?? "";
  await page.keyboard.press("Space");
  await expect(page.getByRole("navigation", { name: "Units of the path" })).toContainText(name);
  await page.getByRole("link", { name: "All the branches" }).click();
  await page.getByRole("button", { name: "Python" }).click();
  await expect(page.getByRole("navigation", { name: "Units of the path" })).toContainText(
    "Python: unit 1",
  );
});

test("in a very wide window the text to type is in front of the hands", async ({ page }) => {
  await page.setViewportSize({ width: 3440, height: 1300 });
  await page.goto("/type/stop:en.fj.3?as=twentieth");
  // The letter to type.
  const letter = page.locator(".light .now");
  await expect(letter).toBeVisible();
  expect((await letter.boundingBox())?.x).toBeGreaterThan(3440 / 6);
});

test("every row of steps begins at the margin of the page", async ({ page }) => {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const way of ["/path", "/branches"]) {
      await page.goto(`${way}?as=twentieth`);
      const left = (await title(page).boundingBox())?.x ?? 0;
      const rows = await page
        .locator("main ol")
        .evaluateAll((all) =>
          all.map((row) => row.querySelector(".block")!.getBoundingClientRect().x),
        );
      expect(rows.length).toBeGreaterThan(2);
      for (const row of rows) expect(Math.abs(row - left)).toBeLessThan(3);
    }
  }
});
