import { type Page, type Route, expect, test } from "@playwright/test";

const LINES = Array.from({ length: 12 }, () => "the old boat waits near the bridge");
const title = (page: Page) => page.getByRole("heading", { level: 1 });
const field = (page: Page) => page.getByLabel("Type the text here");

const info = {
  version: "0.0.0",
  setup: false,
  guests: true,
  boards: true,
  language: "en",
  password: 12,
  hidden: {},
  me: null as object | null,
};
const me = { id: 1, name: "Ada", role: "user", passkeys: 0 };
const nothing = { cursor: 0, runs: [], events: [], settings: [], exams: [] };

/**
 * A server of ours, because a real test takes two minutes. It gives a text for six seconds, and
 * judges what comes back unless it is `away`. Gives back what was handed in.
 */
async function serve(page: Page, network = { away: false }) {
  const handed: { place: string; lines: string[]; keys: string }[] = [];
  const reply = (path: string, answer: (route: Route) => object) =>
    page.route(path, (route) =>
      network.away ? route.abort() : route.fulfill({ json: answer(route) }),
    );
  await reply("**/api/info", () => ({ ...info, me }));
  await reply("**/api/sync", () => ({ ...nothing, more: false, again: false, refused: [] }));
  await reply("**/api/exams", () => ({
    id: "0192-a",
    lines: LINES,
    seconds: 6,
    expires_at: Date.now() + 600_000,
  }));
  await reply("**/api/exams/*", (route) => {
    const run = route.request().postDataJSON();
    handed.push(run);
    const { language, layout, day, at } = run;
    const facts = { accuracy: 100, passage: true, counts: true };
    return { id: "0192-a", at, day, language, layout, speed: 200, ...facts };
  });
  return handed;
}

/** From the page of the ranks to the last letter of a test. */
async function take(page: Page): Promise<void> {
  await page.goto("/ranks");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("First test");
  await page.keyboard.press("Space");
  await expect(field(page)).toBeFocused();
  await page.keyboard.type(LINES.slice(0, 7).join(" "));
}

test("a test is typed, handed in once and judged", async ({ page }) => {
  test.slow();
  const handed = await serve(page);
  await take(page);
  // It ends with its time, and not before.
  await expect(title(page)).toHaveText("40 words a minute", { timeout: 10_000 });
  expect(handed).toHaveLength(1);
  expect(handed[0]).toMatchObject({ place: "exam:0192-a", lines: LINES });
  expect(handed[0]!.keys).not.toBe("");
  // The hands go on for a moment after the end: what they type is not an answer.
  await page.waitForTimeout(1000);
  await page.keyboard.type("near ");
  await page.waitForTimeout(300);
  await expect(title(page)).toHaveText("40 words a minute");
  await page.waitForTimeout(1000);
  await page.keyboard.press("Space");
  await expect(page).toHaveURL("/ranks");
  await expect(title(page)).toBeFocused();
});

test("without a network a test waits, and goes when the page is opened again", async ({ page }) => {
  test.slow();
  const network = { away: false };
  const handed = await serve(page, network);
  await take(page);
  network.away = true;
  await expect(title(page)).toHaveText("The test is over", { timeout: 10_000 });
  await page.keyboard.press("Escape");
  await expect(page.getByText("Your last test is waiting for the server.")).toBeVisible();
  network.away = false;
  await page.reload();
  await expect.poll(() => handed.length).toBe(1);
  expect(handed[0]).toMatchObject({ place: "exam:0192-a", lines: LINES });
  await expect(page.getByText("Your last test is waiting for the server.")).toBeHidden();
});

test("whoever has no account is told why there are no tests", async ({ page }) => {
  await page.route("**/api/info", (route) => route.fulfill({ json: info }));
  await page.goto("/ranks");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("No rank yet");
  await page.getByRole("link", { name: "Sign in with your account" }).click();
  await expect(page).toHaveURL("/login");
});
