import { type Page, expect, test } from "@playwright/test";

// People who do not see the screen, or not well, or have no mouse.
test.use({ baseURL: process.env["BATTUTA_LOOK_URL"] ?? "" });

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const field = (page: Page) => page.getByLabel("Type the text here");
/** What a screen reader is given to say. */
const said = (page: Page) => page.locator("main > [role=status]");

/** Presses Tab until the focus is on it, as whoever listens for its name. */
async function tabTo(page: Page, name: RegExp): Promise<void> {
  const wanted = page.getByRole("button", { name });
  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(wanted.first()).toBeFocused({ timeout: 50 });
  }).toPass({ intervals: [0] });
}

/** What is written last on the white step ends above its button. */
async function clear(page: Page): Promise<void> {
  const step = page.locator(".stand .now");
  const button = step.getByRole("button", { name: /^Press space/u });
  await expect(async () => {
    const words = await step.getByRole("button", { name: /again/iu }).boundingBox();
    const under = await button.boundingBox();
    expect(words && under && words.y + words.height <= under.y + 1).toBe(true);
  }).toPass();
}

test("a stop from the path to its stars, with the keys and the ears", async ({ page }) => {
  await page.goto("/?as=twentieth");
  // The steps behind are in the order of Tab as well as the button.
  await tabTo(page, /stars? out of 3/u);
  await tabTo(page, /^Press space to start$/u);
  await page.keyboard.press("Space");
  await expect(field(page)).toBeFocused();

  // The whole line is said when it begins, then the first key.
  const lines = await page.locator("#text").innerText();
  const [line = ""] = lines.split("\n");
  await expect(said(page)).toContainText(line.trim().split(" ").slice(0, 3).join(" "));
  await page.keyboard.press("=");
  await expect(said(page)).toContainText("You pressed");

  // On the button the space bar leaves, and nothing else says what it does.
  const lost = page.getByText("press space to continue", { exact: false });
  await field(page).blur();
  await expect(lost).toBeVisible();
  await page.getByRole("button", { name: "Esc to leave" }).focus();
  await expect(lost).toBeHidden();
  await field(page).focus();

  await page.keyboard.type((await page.locator("#text").textContent()) ?? "");
  await expect(title(page)).toBeFocused();
  await expect(title(page)).toHaveAccessibleDescription(/Finish ?, star won/u);
});

test("letters spaced by the person keep off the buttons", async ({ page }) => {
  await page.goto("/shop?as=sixtieth");
  await page.getByRole("button", { name: "Sounds", exact: true }).click();
  await page.evaluate(() => {
    const spaced = new CSSStyleSheet();
    spaced.replaceSync("* { letter-spacing: 0.12em !important; word-spacing: 0.16em !important }");
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, spaced];
  });
  await expect(page.locator(":root")).toHaveAttribute("data-spaced", "");
  await clear(page);
});

test("a page enlarged four times has no words under a button, and none out of the window", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 256 });
  await page.goto("/shop?as=twentieth");
  await clear(page);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(wide).toBeLessThanOrEqual(0);
});

test("a word that comes back in the echo is said again", async ({ page }) => {
  await page.goto("/?as=first");
  await expect(title(page)).toBeVisible();
  await page.goto("/type/game:echo.3");
  await expect(said(page)).toHaveText(/\w/u);
  const before = await said(page).textContent();
  // The same word, which only a character that nobody sees makes new.
  await expect.poll(() => said(page).textContent()).not.toBe(before);
  await expect(said(page)).toHaveText(before ?? "");
});

test("a tall step shows its name to the keyboard, and stays still under a finger", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 256 });
  await page.goto("/rivals?as=twentieth");
  const boards = page.locator("ol").getByRole("link", { name: /^Leaderboards/u });
  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(boards).toBeFocused({ timeout: 50 });
  }).toPass({ intervals: [0] });
  for (const words of ["strong", "span:last-child > span:last-child"])
    await expect(boards.locator(words)).toBeInViewport({ ratio: 0.9 });

  // A step that is half out of the window.
  await page.setViewportSize({ width: 500, height: 800 });
  await page.goto("/");
  const behind = page.locator(".step.done").getByRole("button").last();
  const box = await behind.boundingBox();
  if (!box) throw new Error("there is no step behind");
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height - 40);
  await page.mouse.down();
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(done)));
  await page.mouse.up();
  await expect(field(page)).toBeFocused();
});

test("what a small step says stays inside its slope", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?as=sixtieth");
  await expect(page.locator(".sign .hint").first()).toBeVisible();
  // A word stands up in a box that leans: its foot is further right than its middle.
  const out = await page.locator(".sign .hint span").evaluateAll((words) =>
    words.flatMap((word) => {
      if (!(word instanceof HTMLElement) || !word.offsetParent) return [];
      const right = word.offsetLeft + word.offsetWidth + 0.21 * word.offsetHeight;
      return right > word.offsetParent.clientWidth ? [word.textContent] : [];
    }),
  );
  expect(out).toEqual([]);
});
