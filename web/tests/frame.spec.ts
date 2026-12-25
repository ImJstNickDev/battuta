import type { Page, Route } from "@playwright/test";
import { ADA, expect, lookAround, says, test, title } from "./app.ts";

/** Somebody is signed in. */
const answer = (page: Page, change: object = {}) =>
  says(page, { guests: false, me: ADA, ...change });

test.beforeEach(({ page }) => lookAround(page));

test("another page begins from its title, and going back works", async ({ page }) => {
  await answer(page);
  await page.goto("/");
  await page.getByRole("link", { name: "Shop" }).click();
  await expect(page).toHaveURL("/shop");
  await expect(title(page)).toBeFocused();
  await page.goBack();
  const path = page.getByRole("link", { name: "Path", exact: true });
  await expect(path).toHaveAttribute("aria-current", "page");
});

test("a link pressed while the page changes opens all the same", async ({ page }) => {
  await answer(page);
  await page.goto("/");
  await page.getByRole("link", { name: "Shop" }).click();
  await expect(title(page)).toBeFocused();
  await page.getByRole("link", { name: "Practice" }).hover();
  await page.mouse.down();
  await page.evaluate(() => history.back());
  const path = page.getByRole("link", { name: "Path", exact: true });
  await expect(path).toHaveAttribute("aria-current", "page");
  await page.mouse.up();
  await expect(page).toHaveURL("/free");
});

test("a wrong address leads back to the path with the space bar", async ({ page }) => {
  await answer(page);
  await page.goto("/nowhere");
  await expect(title(page)).toHaveText("Page not found");
  await page.keyboard.press("Space");
  await expect(page).toHaveURL("/");
});

test("where there is nothing, every step leads somewhere", async ({ page }) => {
  await answer(page);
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
  await answer(page);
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
  await answer(page);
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
  await answer(page);
  await page.reload();
  await expect(page.getByRole("link", { name: "Ada" })).toBeVisible();
  await expect(page).toHaveURL("/shop");
});

test("a part that does not arrive is asked for once more, then the page says so", async ({
  page,
}) => {
  await answer(page);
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

test("a page that was missing without a network comes when that is back", async ({
  context,
  page,
}) => {
  await answer(page);
  await page.goto("/");
  await expect(title(page)).toBeVisible();
  await context.setOffline(true);
  await page.getByRole("link", { name: "Shop" }).click();
  await expect(page.getByText("This page isn’t downloaded")).toBeVisible();
  await context.setOffline(false);
  await expect(title(page)).toHaveText(/^You have/u);
  await expect(page.getByRole("link", { name: "Shop" })).toHaveAttribute("aria-current", "page");
});

test("a part that was missing without a network comes when that is back", async ({
  context,
  page,
}) => {
  await answer(page);
  await page.route("**/assets/alice-*.js", (route) => route.abort());
  await page.goto("/branches");
  await expect(title(page)).toBeVisible();
  await page.evaluate(() => dispatchEvent(new Event("offline")));
  await page.evaluate(() => {
    history.pushState(null, "", "/book/en.alice");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page.getByText("This page isn’t downloaded")).toBeVisible();
  await page.unroute("**/assets/alice-*.js");
  await context.setOffline(true);
  await context.setOffline(false);
  await expect(title(page)).toHaveText("Alice’s Adventures in Wonderland");
});

test("before the first page is here there is nothing to press", async ({ page }) => {
  await answer(page);
  const held = Promise.withResolvers<void>();
  await page.route("**/assets/Shop-*.js", async (route) => {
    await held.promise;
    await route.continue();
  });
  const asked = page.waitForRequest("**/assets/Shop-*.js");
  // Firefox calls a page loaded only once the parts that it asked for are here too.
  await page.goto("/shop", { waitUntil: "commit" });
  await asked;
  await expect(page.getByRole("img", { name: "Battuta" })).toBeVisible();
  // The page would come under a finger that is still down, and that press would do nothing.
  await expect(page.getByRole("banner").getByRole("link")).toHaveCount(0);
  held.resolve();
  await expect(page.getByRole("link", { name: "Ada" })).toBeVisible();
});

test("whoever leaves while a page is on its way gets where they want", async ({ page }) => {
  await answer(page);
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

test("whoever leaves while a part of a page is on its way gets where they want", async ({
  page,
}) => {
  await answer(page);
  await page.route("**/assets/alice-*.js", () => {});
  const asked = page.waitForRequest("**/assets/alice-*.js");
  await page.goto("/book/en.alice", { waitUntil: "commit" });
  await asked;
  await page.goto("/free", { waitUntil: "commit" });
  await expect(page).toHaveURL("/free");
  await expect(title(page)).toBeVisible();
});

test("whoever wanted to leave and stays gets the page all the same", async ({ page }) => {
  await answer(page);
  await page.goto("/");
  const asked = Promise.withResolvers<Route>();
  await page.route("**/assets/Shop-*.js", (route) => asked.resolve(route), { times: 1 });
  await page.getByRole("link", { name: "Shop" }).click();
  const route = await asked.promise;
  await page.evaluate(() => dispatchEvent(new Event("beforeunload")));
  await route.abort();
  await expect(page.getByRole("link", { name: "Shop" })).toHaveAttribute("aria-current", "page");
});

test("in the smallest window everything is in sight without going sideways", async ({ page }) => {
  await answer(page);
  // A window of 1280 by 1024 at 400% zoom.
  await page.setViewportSize({ width: 320, height: 256 });
  await page.goto("/nowhere");
  const sections = page.getByRole("navigation", { name: "Sections" });
  await expect(sections.getByRole("link", { name: "Shop" })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("answers compressed and cacheable", async ({ request }) => {
  const page = await request.get("/", { headers: { "accept-encoding": "br" } });
  expect(page.headers()).toMatchObject({ "content-encoding": "br", "cache-control": "no-cache" });
  const script = /\/assets\/[^"]+\.js/.exec(await page.text())?.[0];
  expect(script).toBeDefined();
  const file = await request.get(script ?? "");
  expect(file.headers()["cache-control"]).toBe("public, max-age=31536000, immutable");
});
