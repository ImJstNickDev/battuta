import { expect, test } from "@playwright/test";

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
