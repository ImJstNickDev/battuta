import { expect, test } from "@playwright/test";

/** Fails the test on anything the content security policy blocks. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      console.error(`blocked by policy: ${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  page.on("console", (message) => {
    if (message.type() === "error" && message.text().startsWith("blocked by policy")) {
      throw new Error(message.text());
    }
  });
});

test("the first stop works in a build, without a server too", async ({ page }) => {
  await page.route("**/api/**", (route) => route.abort());
  await page.goto("/type/stop:en.fj.1");
  await expect(page.getByLabel("Type the text here")).toBeFocused();
  await expect(page.locator("#intro")).toHaveText(/F and J/);
  // Every letter is a key of every keyboard.
  await page.keyboard.type((await page.locator("#text").textContent()) ?? "");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your first stop!");
});

test("follows the language of the browser", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ locale: "it-IT", ...(baseURL ? { baseURL } : {}) });
  // The server of the tests has no owner yet, and would ask for one.
  await context.route("**/api/**", (route) => route.abort());
  const page = await context.newPage();
  await page.goto("/type/stop:it.fj.1");
  await expect(page.locator("html")).toHaveAttribute("lang", "it");
  await expect(page.getByLabel("Scrivi qui il testo")).toBeFocused();
  await context.close();
});

test("answers compressed and cacheable", async ({ request }) => {
  const page = await request.get("/", { headers: { "accept-encoding": "br" } });
  expect(page.headers()).toMatchObject({ "content-encoding": "br", "cache-control": "no-cache" });
  const script = /\/assets\/[^"]+\.js/.exec(await page.text())?.[0];
  expect(script).toBeDefined();
  const answer = await request.get(script ?? "");
  expect(answer.headers()["cache-control"]).toBe("public, max-age=31536000, immutable");
});
