import { type Page, expect, test } from "@playwright/test";

// Somebody with a past, and with points: only the app during development knows them.
test.use({ baseURL: process.env["BATTUTA_LOOK_URL"] ?? "" });

const step = (page: Page) => page.locator(".stand .now");
const name = (page: Page) => step(page).getByRole("heading");
const points = async (page: Page) =>
  Number((await page.locator("h1").textContent())?.replaceAll(/\D/gu, ""));
/** What the ball on the page looks like. */
const ball = (page: Page) => page.locator("span.ball.waiting use");

async function open(page: Page, kind: string): Promise<void> {
  await page.goto("/shop?as=twentieth");
  await page.getByRole("button", { name: kind, exact: true }).click();
  await expect(name(page)).toBeVisible();
}

test("tries a ball, buys it, and wears it on the path", async ({ page }) => {
  await open(page, "Balls");
  await expect(name(page)).toHaveText("Standard");
  const before = await points(page);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(name(page)).toHaveText("Button");
  await expect(ball(page)).toHaveAttribute("href", /ball\.button/u);
  const price = Number(/(\d+) points/u.exec((await step(page).textContent()) ?? "")?.[1]);

  // Nobody has bought anything: away from the shop it is gone.
  await page.getByRole("link", { name: "Path", exact: true }).click();
  await expect(page.locator(".stairs .ball")).toBeVisible();
  await expect(page.locator(".ball use")).toHaveCount(0);

  await page.getByRole("link", { name: "Shop", exact: true }).click();
  await page.getByRole("button", { name: "Balls", exact: true }).click();
  await page.locator(".stand button").filter({ hasText: "Button" }).click();
  await expect(name(page)).toBeFocused();
  await page.keyboard.press("Space");
  await expect(step(page).getByRole("button")).toHaveText("Press space to use it");
  expect(await points(page)).toBe(before - price);
  // The button does not listen for a moment: a second press may be the habit.
  await expect(step(page).getByRole("button")).not.toHaveAttribute("aria-disabled");
  await page.keyboard.press("Space");
  await expect(step(page)).toContainText("In use.");

  await page.getByRole("link", { name: "Path", exact: true }).click();
  await expect(page.locator(".stairs .ball use")).toHaveAttribute("href", /ball\.button/u);
});

test("the space bar buys at once, whatever was pressed before", async ({ page }) => {
  await open(page, "Balls");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(name(page)).toBeFocused();
  const before = await points(page);
  await page.keyboard.press("Space");
  await expect.poll(() => points(page)).toBeLessThan(before);

  await page.getByRole("button", { name: "Parties", exact: true }).click();
  await page.keyboard.press("ArrowRight");
  await expect(name(page)).toHaveText("Curtain");
  await step(page).getByRole("button", { name: "Again" }).click();
  await expect(name(page)).toBeFocused();
  const left = await points(page);
  await page.keyboard.press("Space");
  await expect.poll(() => points(page)).toBeLessThan(left);
});

test("the line can be typed, and its spaces buy nothing", async ({ page }) => {
  await open(page, "Sounds");
  await page.keyboard.press("ArrowRight");
  await expect(name(page)).toHaveText("Wood");
  const before = await points(page);
  const typed = step(page).locator(".typed");
  await page.keyboard.type("the cat ");
  await expect(typed).toHaveText("The cat", { useInnerText: true });
  await page.keyboard.type("sleeps ");
  await expect(typed).toHaveText("The cat sleeps");
  // The line begins again, and the space bar is the button once more.
  await expect(typed).toHaveCount(0);
  expect(await points(page)).toBe(before);
  await page.keyboard.press("Space");
  await expect.poll(() => points(page)).toBeLessThan(before);
});

test("colours are tried on the whole page, and nothing keeps them", async ({ page }) => {
  const ground = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  await open(page, "Colours");
  const before = await ground();
  await page.keyboard.press("ArrowRight");
  await expect.poll(ground).not.toBe(before);
  expect(await page.evaluate(() => String(localStorage["colours"] ?? ""))).toBe("");
  await page.keyboard.press("ArrowLeft");
  await expect.poll(ground).toBe(before);
});

test("what was won is shown first, and only once", async ({ page }) => {
  await page.goto("/shop?as=twentieth");
  await expect(name(page)).toHaveText("Footprints");
  await expect(step(page)).toContainText("You won it with 7 days in a row.");
  await page.getByRole("button", { name: "Balls", exact: true }).click();
  await expect(page.locator(".kinds .unseen")).toHaveCount(0);
});

test("a pause goes to the others, and the next one is for sale", async ({ page }) => {
  await open(page, "Pauses");
  await expect(name(page)).toHaveText("The first pause");
  await step(page).getByRole("button").click();
  await expect(name(page)).toHaveText("The second pause");
});

test("a finger tries what it touches", async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: process.env["BATTUTA_LOOK_URL"] ?? "",
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await open(page, "Balls");
  await expect(name(page)).toHaveText("Standard");
  await page.locator(".stand button").filter({ hasText: "Lemon" }).tap();
  await expect(name(page)).toHaveText("Lemon");
  // On a narrow step the metronome still keeps clear of the next one.
  const spare = await step(page).evaluate((white: HTMLElement) => {
    const metronome = white.querySelector(".metronome")!.getBoundingClientRect();
    return white.getBoundingClientRect().left + white.offsetWidth - metronome.right;
  });
  expect(spare).toBeGreaterThan(6);
  await context.close();
});

test("the name keeps clear of a title with many points", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/shop?as=sixtieth");
  const [title, me] = await Promise.all([
    page.locator("h1").boundingBox(),
    page.locator(".me").boundingBox(),
  ]);
  expect(me?.x).toBeGreaterThan((title?.x ?? 0) + (title?.width ?? 0));
});
