import { type Page, expect, test } from "@playwright/test";

/** Somebody who has bought this trail and wears it, or who has nothing. */
async function visit(page: Page, trail?: string): Promise<string[]> {
  const me = { id: 1, name: "Ada", role: "user", passkeys: 0, duels: 0 };
  await page.route("**/api/info", (route) =>
    route.fulfill({
      json: {
        version: "0.0.0",
        setup: false,
        guests: false,
        boards: true,
        language: "en",
        password: 12,
        hidden: {},
        me,
      },
    }),
  );
  const at = Date.now();
  const id = "0198c0de-0000-7000-8000-000000000001";
  const data = { item: trail, price: 0 };
  await page.route("**/api/sync", (route) =>
    route.fulfill({
      json: {
        cursor: 1,
        latest: 1,
        runs: [],
        events: trail ? [{ id, at, day: "2026-01-01", kind: "buy", data }] : [],
        settings: trail ? [{ key: "trail", value: trail, at }] : [],
        exams: [],
        more: false,
        again: false,
        refused: [],
      },
    }),
  );
  const asked: string[] = [];
  page.on("request", (request) => asked.push(new URL(request.url()).pathname));
  await page.goto("/");
  await expect(page.locator(".stairs li").first()).toBeVisible();
  return asked;
}

const LOOK =
  /\/(ribbon|echo|kangaroo|loop|parachute|snow|petals|splash|leaves|footprints|comet|trails|Party)-/u;

test("whoever wears no trail downloads none", async ({ page }) => {
  const asked = await visit(page);
  await page.waitForLoadState("networkidle");
  expect(asked.filter((path) => LOOK.test(path))).toEqual([]);
});

test("whoever wears a trail downloads that one alone", async ({ page }) => {
  const asked = await visit(page, "trail.echo");
  await expect.poll(() => asked.some((path) => path.includes("/echo-"))).toBe(true);
  expect(asked.filter((path) => /\/(loop|snow|comet)-/u.test(path))).toEqual([]);
});

// The policy of the server and the browser both have a word on parts of other files.
for (const part of ["ball.lemon.svg#look", "metronome.spoon.svg#arm", "plate.checks.svg#look"]) {
  test(`the page can draw ${part}`, async ({ page }) => {
    await page.goto("/");
    const drawing = await page.evaluateHandle((href) => {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
      use.setAttribute("href", href);
      svg.append(use);
      document.body.append(svg);
      return use;
    }, `/looks/${part}`);
    await expect.poll(() => drawing.evaluate((use) => use.getBBox().height)).toBeGreaterThan(50);
  });
}

/** The files of letters that the page asks for, without their folder and their hash. */
function fontsOf(page: Page): string[] {
  const fonts: string[] = [];
  page.on("request", (request) => {
    const [, name] = /\/assets\/([\w-]+)-[\w-]{8}\.woff2$/u.exec(request.url()) ?? [];
    if (name) fonts.push(name);
  });
  return fonts;
}

const title = (page: Page) => page.getByRole("heading", { level: 1 });

/** As the shop does, straight in what the browser keeps. */
async function wearPoster(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const [{ name = "" } = {}] = await indexedDB.databases();
    const opening = indexedDB.open(name);
    await new Promise((resolve) => (opening.onsuccess = resolve));
    const writing = opening.result.transaction("settings", "readwrite");
    const setting = { key: "typeface", value: "typeface.poster", at: 1 };
    writing.objectStore("settings").put(setting, setting.key);
    await new Promise((resolve) => (writing.oncomplete = resolve));
  });
}

test("only who wears a typeface downloads it, and the page comes with it", async ({ page }) => {
  const fonts = fontsOf(page);
  await page.goto("/nowhere");
  await expect(title(page)).toBeVisible();
  expect(fonts).toEqual(["atkinson-next"]);

  await wearPoster(page);
  await page.reload();
  // Nothing changes its letters in front of the eyes: they are there with the first title.
  await expect(title(page)).toBeVisible();
  await expect(title(page)).toHaveCSS("font-family", /^"?typeface\.poster/u);
  expect(await page.evaluate(() => document.fonts.check('20px "typeface.poster"'))).toBe(true);
  expect(new Set(fonts)).toEqual(new Set(["atkinson-next", "poster"]));
});

test("a typeface that never arrives keeps nobody waiting", async ({ page }) => {
  await page.goto("/nowhere");
  await expect(title(page)).toBeVisible();
  await wearPoster(page);
  await page.route("**/assets/poster-*.woff2", () => new Promise(() => {}));
  await page.goto("/nowhere", { waitUntil: "commit" });
  await expect(title(page)).toBeVisible();
  await expect(title(page)).toHaveCSS("font-family", /^"?Atkinson Next/u);
});

test("a typeface that cannot come leaves the usual letters", async ({ page }) => {
  await page.route("**/assets/poster-*.woff2", (route) => route.abort());
  await page.goto("/nowhere");
  await expect(title(page)).toBeVisible();
  await wearPoster(page);
  await page.reload();
  await expect(title(page)).toHaveCSS("font-family", /^"?Atkinson Next/u);
});
