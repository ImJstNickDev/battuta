import { type Page, expect, test } from "@playwright/test";

/** Somebody who has bought this trail and wears it, or who has nothing. */
async function visit(page: Page, trail?: string): Promise<string[]> {
  const me = { id: 1, name: "Ada", role: "user", passkeys: 0 };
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
for (const part of ["ball.lemon.svg#look", "metronome.spoon.svg#arm"]) {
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
    await expect.poll(() => drawing.evaluate((use) => use.getBBox().height)).toBeGreaterThan(80);
  });
}
