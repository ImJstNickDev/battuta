import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { expect, LOOK, test, title } from "./app.ts";

const FROST = readFileSync(`${import.meta.dirname}/../src/look/colours/frost.css`, "utf8");

const around = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
const bar = (page: Page) => page.locator("meta[name=theme-color]");

test("the window has the colours of the last visit before the app is there", async ({ page }) => {
  await page.addInitScript((rules) => {
    localStorage["colours"] = rules;
    localStorage["ground"] = "mint";
    localStorage["theme"] = "dark";
  }, FROST);
  await page.route("**/assets/*.js", (route) => route.abort());
  await page.goto("/");
  // The dark one of the third ground of that set.
  const [, dark = ""] = /\.mint \{\s*--ground: light-dark\(#\w+, (#\w+)\)/u.exec(FROST) ?? [];
  const parts = [1, 3, 5].map((at) => Number.parseInt(dark.slice(at, at + 2), 16));
  expect(await around(page)).toBe(`rgb(${parts.join(", ")})`);
});

test("a first visit is dark before the app is there, for whoever wants it dark", async ({
  page,
}) => {
  await page.route("**/assets/*.js", (route) => route.abort());
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const light = await around(page);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(() => around(page)).not.toBe(light);
});

test("the window and the bar of the browser follow the page", async ({ page }) => {
  await page.goto("/nowhere");
  // Until then the ground is the one of the last visit.
  await title(page).waitFor();
  const ground = () =>
    page.evaluate(() => getComputedStyle(document.querySelector(".battuta")!).backgroundColor);
  const light = await ground();
  await expect(bar(page)).toHaveAttribute("content", light);
  expect(await around(page)).toBe(light);

  await page.emulateMedia({ colorScheme: "dark" });
  await expect(bar(page)).not.toHaveAttribute("content", light);
  await expect(bar(page)).toHaveAttribute("content", await ground());

  // As when another unit of the path is shown.
  // The other name is one that a build gives, and only looks like a ground.
  await page.evaluate(
    () => (document.querySelector(".battuta")!.className = "battuta s1sunk pink"),
  );
  await expect(bar(page)).toHaveAttribute("content", await ground());
  expect(await page.evaluate(() => localStorage["ground"])).toBe("pink");
});

test("a set of colours from the shop is there before the app, as when it was left", async ({
  page,
}) => {
  // Marta wears the ones of citrus.
  await page.goto(`${LOOK}/settings?as=rich`);
  await title(page).waitFor();
  const ground = await page.evaluate(
    () => getComputedStyle(document.querySelector(".battuta")!).backgroundColor,
  );
  await expect.poll(() => around(page)).toBe(ground);
  // During development the first colours come with the code: only a build can show them alone.
  const kept = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
  await page.addInitScript((values) => Object.assign(localStorage, values), kept);
  await page.route("**/assets/*.js", (route) => route.abort());
  await page.goto("/");
  expect(await around(page)).toBe(ground);
});

test("what the shop and the ranks draw can be missing, and the page stays", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  const missing = new Set<string>();
  await page.route(/\/(?:Rank\.svelte|colours\/wear\.ts|trails\/index\.ts)$/u, (route) => {
    missing.add(new URL(route.request().url()).pathname);
    return route.abort();
  });
  // Where something is wrong, the space bar reloads.
  const space = page.getByRole("button", { name: /^Press space to (?:start|continue)$/u });
  // One of these two people wears a set of colours, and the other leaves a trail.
  for (const [who, parts] of [
    ["rich", 2],
    ["sixtieth", 3],
  ] as const) {
    await page.goto(`${LOOK}/?as=${who}`);
    await expect.poll(() => missing.size).toBe(parts);
    await expect(space).toBeVisible();
  }
  expect(errors).toEqual([]);
});
