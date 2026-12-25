import { type Page, expect, test } from "@playwright/test";

/** Phones, tablets, and windows that nobody expects. Everybody here is made up: see people.ts. */
test.use({ baseURL: process.env["BATTUTA_LOOK_URL"] ?? "" });

/** The last people need some seconds: their whole life is typed first. */
async function arrive(page: Page, person: string): Promise<void> {
  await page.goto(`/?as=${person}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

/** Another page, without making the person again. */
async function open(page: Page, path: string): Promise<void> {
  await page.evaluate((to) => {
    const link = document.createElement("a");
    link.href = to;
    document.body.append(link);
    link.click();
    link.remove();
  }, path);
  await expect(page).toHaveURL(path);
  await expect(page).toHaveTitle(/ - Battuta$/u);
}

/** What a finger would miss: links and buttons under 44 pixels, with what they catch around them. */
const missed = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("a, button, summary")].flatMap((one) => {
      const { width, height } = one.getBoundingClientRect();
      if (!one.checkVisibility() || width < 2) return [];
      return width >= 43.5 && height >= 43.5 ? [] : [`${one.innerText} ${width} x ${height}`];
    }),
  );

/** The words that something else covers, or that lie on others: whatever is drawn there leans. */
const covered = (page: Page, words: string): Promise<string[]> =>
  page.locator(words).evaluateAll((all) =>
    all.flatMap((one) => {
      // What is not drawn covers nothing, and nothing covers it.
      if (!one.checkVisibility()) return [];
      const range = document.createRange();
      range.selectNodeContents(one);
      const { left, right, top, bottom } = range.getBoundingClientRect();
      const seen = [left + 1, right - 1].every((x) => {
        if (x < 0 || x > innerWidth) return true;
        const there = document
          .elementsFromPoint(x, (top + bottom) / 2)
          .find((other) => !other.matches("input"));
        return !there || there.contains(one) || one.contains(there);
      });
      return seen ? [] : [one.textContent];
    }),
  );

test.describe("on a phone", () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true });

  test("people read and change what they like, with a finger", async ({ page }) => {
    await arrive(page, "first");
    await expect(page.locator(".strike")).toContainText("You need a real keyboard to type.");
    for (const path of ["/path", "/ranks", "/free", "/shop", "/me", "/me/about/speed", "/"]) {
      await open(page, path);
      expect(await missed(page), path).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(320);
    }
    await page.getByRole("link", { name: "Settings" }).first().tap();
    await expect(page).toHaveURL("/settings");
    expect(await missed(page)).toEqual([]);
  });

  test("the next rank is there to read, and what a test needs", async ({ page }) => {
    await arrive(page, "sixtieth");
    await open(page, "/ranks");
    await expect(page.locator(".strike")).toContainText(/you need\s2\stests/u);
    await expect(page.locator(".strike")).toContainText("You need a real keyboard to type.");
  });

  test("nobody is asked for a space bar", async ({ page }) => {
    await page.goto("/nowhere?as=first");
    await page.getByRole("button", { name: "Tap to go back to the path" }).tap();
    await expect(page).toHaveURL("/");
  });

  test("a lesson waits for a real keyboard", async ({ page }) => {
    await arrive(page, "first");
    await open(page, "/type/stop:en.fj.1");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("You need a keyboard");
    await page.keyboard.press("Shift");
    await expect(page.getByLabel("Type the text here")).toBeFocused();
  });
});

test("the keyboard on the screen is not a real one", async ({ browser }) => {
  const phone = { hasTouch: true, viewport: { width: 390, height: 844 } };
  const context = await browser.newContext({
    baseURL: process.env["BATTUTA_LOOK_URL"] ?? "",
    ...phone,
  });
  const page = await context.newPage();
  await arrive(page, "first");
  await open(page, "/free/text");
  await page.getByRole("textbox").first().fill("");
  await page.keyboard.type("a cat");
  await open(page, "/");
  await expect(page.locator(".strike")).toContainText("You need a real keyboard to type.");
  await context.close();
});

test("everybody finds the settings in the header", async ({ page }) => {
  await arrive(page, "twentieth");
  for (const width of [320, 390, 820, 1180, 1280, 1440, 2560]) {
    await page.setViewportSize({ width, height: 800 });
    const link = page.locator("header").getByRole("link", { name: "Settings" });
    await expect(link).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test("the weeks of a long year stay below the title on a tablet", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await arrive(page, "finished");
  await open(page, "/me");
  const weeks = page.getByRole("list", { name: "Speed by week" });
  await expect(weeks.locator("li").first()).toBeVisible();
  const top = await weeks.evaluate((list) =>
    Math.min(...[...list.children].map((step) => step.getBoundingClientRect().top)),
  );
  const title = await page.getByRole("heading", { level: 1 }).boundingBox();
  expect(top).toBeGreaterThan((title?.y ?? 0) + (title?.height ?? 0));
});

for (const [width, height] of [
  [844, 390],
  [1201, 500],
] as const) {
  test(`a window of ${width}x${height} has the steps below the words`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await arrive(page, "sixtieth");
    /** How far the drawing begins under the last word. */
    const below = async (drawing: string): Promise<number> => {
      const [words, stands] = await Promise.all([
        page.locator(".told").boundingBox(),
        page.locator(drawing).first().boundingBox(),
      ]);
      return (stands?.y ?? 0) - (words?.y ?? 0) - (words?.height ?? 0);
    };
    expect(await below(".view .ball")).toBeGreaterThanOrEqual(0);
    await page.getByRole("button", { name: "Show as a road" }).click();
    expect(await below(".view .pawn svg")).toBeGreaterThanOrEqual(0);
  });
}

test("the links of the challenges stay below the title in a narrow window", async ({ page }) => {
  await arrive(page, "twentieth");
  await open(page, "/rivals");
  const links = page.locator(".list a");
  await expect(links).toHaveCount(3);
  // They are shown up to 640 pixels: from there on the steps themselves are in sight.
  for (const width of [640, 641, 700]) {
    await page.setViewportSize({ width, height: 720 });
    if (width === 640) await expect(links.first()).toBeVisible();
    expect(await covered(page, ".list a"), `${width}`).toEqual([]);
  }
});

test.describe("on a tablet", () => {
  test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true });

  test("no word lies under a step", async ({ page }) => {
    await page.goto("/?as=nobody");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("You need a keyboard");
    const steps = page.locator(".step:not(.now) p");
    await expect(steps).toHaveCount(4);
    const over = await steps.evaluateAll((all) => {
      const lines: DOMRect[] = [];
      for (const one of document.querySelectorAll(".told :is(h1, p)")) {
        const range = document.createRange();
        range.selectNodeContents(one);
        lines.push(...range.getClientRects());
      }
      return all.filter((one) => {
        const name = one.getBoundingClientRect();
        return lines.some((line) => line.right > name.left && line.bottom > name.top);
      }).length;
    });
    expect(over).toBe(0);
    await arrive(page, "first");
    await open(page, "/free");
    expect(await covered(page, ".step:not(.on) b span")).toEqual([]);
  });
});

test("the rain always has a word in sight, and its ground too", async ({ page }) => {
  // A window of 1280 by 720 at 400% zoom.
  await page.setViewportSize({ width: 320, height: 180 });
  await arrive(page, "twentieth");
  await open(page, "/type/game:rain.7");
  const word = page.locator(".drop:not(.taken, .lost)").first();
  await expect(page.locator(".earth")).toBeInViewport({ ratio: 1 });
  for (let taken = 0; taken < 5; taken += 1) {
    const said = (await word.innerText()).trim();
    await expect(word).toBeInViewport({ timeout: 500 });
    await page.keyboard.type(said);
  }
});
