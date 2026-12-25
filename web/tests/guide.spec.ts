import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

// The guides send people to pages that only the app during development has.
test.use({ baseURL: process.env["BATTUTA_LOOK_URL"] ?? "" });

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
    await expect(page.locator("main").first(), address).toBeVisible();
    await expect(page.getByRole("heading", { name: "Page not found" }), address).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});
