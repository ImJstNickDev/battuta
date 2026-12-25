import { type Page, expect, test } from "@playwright/test";

const me = { id: 1, name: "Ada", role: "user", passkeys: 0, duels: 0 };

/** What the server says of itself and of who is there. */
const answer = (page: Page, change: object) =>
  page.route("**/api/info", (route) =>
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
        ...change,
      },
    }),
  );

/** Whoever has never typed meets the questions of the first visit, unless they are only looking around. */
test.beforeEach(({ page }) =>
  page.addInitScript(() => sessionStorage.setItem("battuta:later", "1")),
);

const title = (page: Page) => page.getByRole("heading", { level: 1 });

test("another page begins from its title, and going back works", async ({ page }) => {
  await answer(page, {});
  await page.goto("/");
  await page.getByRole("link", { name: "Shop" }).click();
  await expect(page).toHaveURL("/shop");
  await expect(title(page)).toBeFocused();
  await page.goBack();
  const path = page.getByRole("link", { name: "Path", exact: true });
  await expect(path).toHaveAttribute("aria-current", "page");
});

test("a wrong address leads back to the path with the space bar", async ({ page }) => {
  await answer(page, {});
  await page.goto("/nowhere");
  await expect(title(page)).toHaveText("Page not found");
  await page.keyboard.press("Space");
  await expect(page).toHaveURL("/");
});

test("where there is nothing, every step leads somewhere", async ({ page }) => {
  await answer(page, {});
  await page.goto("/me/nothing");
  await expect(title(page)).toHaveText("This exercise doesn’t exist");
  await page.getByRole("main").getByRole("link", { name: "Shop" }).click();
  await expect(page).toHaveURL("/shop");
  await page.goto("/book/en.nothing");
  await expect(title(page)).toHaveText("This book doesn’t exist");
  await page.keyboard.press("Space");
  await expect(page).toHaveURL("/branches");
});

test("steps fill the window and no more, and every name fits on its own", async ({ page }) => {
  await answer(page, {});
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/me/nothing");
  await expect(title(page)).toBeVisible();
  // One pixel more would bring a bar for scrolling, on every page.
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(900);
  const names = page.getByRole("main").getByRole("listitem").getByRole("link");
  await expect(names).toHaveCount(5);
  const whole = names.evaluateAll((links) =>
    links.filter((link) => {
      const { right, top, height } = link.querySelector("span")!.getBoundingClientRect();
      return link.contains(document.elementFromPoint(right, top + height / 2));
    }),
  );
  expect(await whole).toHaveLength(5);
});

test("a page that breaks while it opens has a way out too", async ({ page }) => {
  await answer(page, {});
  await page.route("**/assets/alice-*.js", (route) => route.abort());
  await page.goto("/book/en.alice");
  await expect(title(page)).toHaveText("There was an error");
  await expect(page.getByRole("button", { name: /reload/u })).toBeInViewport({ ratio: 1 });
  await page.getByRole("main").getByRole("link", { name: "Path" }).click();
  await expect(page).toHaveURL("/");
});

test("before signing in there is only the question, and then the page wanted", async ({ page }) => {
  await answer(page, { me: null });
  await page.goto("/shop");
  await expect(title(page)).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await expect(page).toHaveURL("/shop");
  await answer(page, {});
  await page.reload();
  await expect(page.getByRole("link", { name: "Ada" })).toBeVisible();
  await expect(page).toHaveURL("/shop");
});

test("before the owner exists every address leads to the first page", async ({ page }) => {
  await answer(page, { setup: true, me: null });
  await page.goto("/shop");
  await expect(page).toHaveURL("/setup");
});

test("a part that does not arrive is asked for once more, then the page says so", async ({
  page,
}) => {
  await answer(page, {});
  // Not the requests for the part: a browser may fetch it ahead, and then ask again.
  let asked = 0;
  page.on("request", (request) => {
    if (request.isNavigationRequest()) asked += 1;
  });
  await page.route("**/assets/Shop-*.js", (route) => route.fulfill({ status: 404 }));
  await page.goto("/shop");
  await expect(title(page)).toHaveText("There was an error");
  expect(asked).toBe(2);
});

test("whoever leaves while a page is on its way gets where they want", async ({ page }) => {
  await answer(page, {});
  await page.goto("/");
  // Firefox gives up what is on its way as soon as somebody leaves: nothing is wrong then.
  await page.route("**/assets/Shop-*.js", () => {});
  const asked = page.waitForRequest("**/assets/Shop-*.js");
  await page.getByRole("link", { name: "Shop" }).click();
  await asked;
  await page.goto("/free");
  await expect(page).toHaveURL("/free");
  await expect(title(page)).toBeVisible();
});

test("in the smallest window everything is in sight without going sideways", async ({ page }) => {
  await answer(page, {});
  // A window of 1280 by 1024 at 400% zoom.
  await page.setViewportSize({ width: 320, height: 256 });
  await page.goto("/nowhere");
  const sections = page.getByRole("navigation", { name: "Sections" });
  await expect(sections.getByRole("link", { name: "Shop" })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
