import { readFileSync } from "node:fs";
import { expect, lookTest as test } from "./app.ts";

/** The guides send people to pages that only the app during development has. */
const addresses = new Set(
  ["CONTRIBUTING.md", "DESIGN.md", "docs/translate.md"].flatMap((path) =>
    Array.from(
      readFileSync(new URL(`../../${path}`, import.meta.url), "utf8").matchAll(
        /`(\/(?:look\b|\?as=.)[^`<\n]*)`/gu,
      ),
      ([, address = ""]) => address,
    ),
  ),
);

test("every address in the guides opens a page", async ({ page }) => {
  // Some of these pages show a hundred things at once.
  test.slow();
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  expect(addresses.size).toBeGreaterThan(10);
  for (const address of addresses) {
    await page.goto(address);
    // The one with four months of exercises has to make them first.
    await expect(page.locator("main").first(), address).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("heading", { name: "Page not found" }), address).toHaveCount(0);
    // For Safari a part that was still on its way when the page is left is an error.
    await page.waitForLoadState("networkidle");
  }
  expect(errors).toEqual([]);
});
