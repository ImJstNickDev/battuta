import type { Page, Route } from "@playwright/test";
import { ADA, expect, field, GUEST, says, test, title } from "./app.ts";

const LINES = Array.from({ length: 12 }, () => "the old boat waits near the bridge");
const nothing = { cursor: 0, latest: 0, runs: [], events: [], settings: [], exams: [] };

/**
 * A server of ours, because a real test takes two minutes of a real clock. It gives a text, and
 * judges what comes back unless it is `away`. Gives back what was handed in.
 */
async function serve(page: Page, network = { away: false }) {
  const handed: { place: string; language: string; lines: string[]; keys: string }[] = [];
  const reply = (path: string, answer: (route: Route) => object) =>
    page.route(path, (route) =>
      network.away ? route.abort() : route.fulfill({ json: answer(route) }),
    );
  await reply("**/api/info", () => ({ ...GUEST, me: ADA }));
  await reply("**/api/sync", () => ({ ...nothing, more: false, again: false, refused: [] }));
  await reply("**/api/exams", () => ({
    id: "0192-a",
    lines: LINES,
    seconds: SECONDS,
    valid: 600_000,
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

const SECONDS = 120;

/** From the page of the ranks to the last letter of a test. The clock is ours until it is over. */
async function take(page: Page): Promise<void> {
  await page.clock.install();
  await page.goto("/ranks");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("First test");
  await page.keyboard.press("Space");
  await expect(field(page)).toBeFocused();
  await page.keyboard.type(LINES.slice(0, 7).join(" "));
}

/** The time of a test goes by. */
const over = (page: Page) => page.clock.fastForward(1000 * SECONDS);

test("a test is typed, handed in once and judged", async ({ page, context }) => {
  const handed = await serve(page);
  const other = await context.newPage();
  await serve(other);
  await other.goto("/settings");
  await take(page);
  // The text is still in the language that it was asked in.
  await other.getByRole("radio", { name: "Italiano" }).check();
  // It ends with its time, and not before.
  await expect(field(page)).toBeFocused();
  await over(page);
  await expect(title(page)).toHaveText("40 words a minute");
  expect(handed).toHaveLength(1);
  expect(handed[0]).toMatchObject({ place: "exam:0192-a", language: "en", lines: LINES });
  expect(handed[0]!.keys).not.toBe("");
  // The hands go on for a moment after the end: what they type is not an answer.
  await page.clock.fastForward(1000);
  await page.keyboard.type("near ");
  await page.clock.fastForward(1000);
  await expect(title(page)).toHaveText("40 words a minute");
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL("/ranks");
  await expect(title(page)).toBeFocused();
});

test("without a network a test waits, and goes when the page is opened again", async ({ page }) => {
  const network = { away: false };
  const handed = await serve(page, network);
  await take(page);
  network.away = true;
  await over(page);
  await expect(title(page)).toHaveText("The test is over");
  await page.keyboard.press("Escape");
  await expect(page.getByText("Your last test hasn’t reached the server yet.")).toBeVisible();
  network.away = false;
  await page.reload();
  await expect.poll(() => handed.length).toBe(1);
  expect(handed[0]).toMatchObject({ place: "exam:0192-a", language: "en", lines: LINES });
  await expect(page.getByText("Your last test hasn’t reached the server yet.")).toBeHidden();
});

test("a session that ends elsewhere takes no test away", async ({ page }) => {
  const handed = await serve(page);
  await take(page);
  const comesBack = async (who: object = {}) => {
    await says(page, who);
    const heard = page.waitForResponse("**/api/info");
    await page.evaluate(() => void dispatchEvent(new Event("online")));
    await (await heard).finished();
  };
  const refused = { status: 401, json: { error: "unauthorized" } };
  await page.route("**/api/exams/*", (route) => route.fulfill(refused), { times: 1 });
  await comesBack();
  await over(page);
  await expect(title(page)).toHaveText("The test is over");
  await page.keyboard.press("Escape");
  await expect(title(page)).toHaveText("Sign in again");
  expect(handed).toHaveLength(0);
  await comesBack({ me: ADA });
  await expect.poll(() => handed.length).toBe(1);
});

test("what the end of a test has said is not said again on the page of the ranks", async ({
  page,
}) => {
  await serve(page);
  await page.route("**/api/exams/*", (route) =>
    route.fulfill({ status: 400, json: { error: "inconsistent" } }),
  );
  await take(page);
  await over(page);
  await expect(title(page)).toHaveText("This test doesn’t count");
  await page.getByRole("link", { name: "Speed", exact: true }).click();
  await expect(page).toHaveURL("/ranks");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("First test");
  await expect(page.getByText("Your last test doesn’t count.")).toBeHidden();
});

test("whoever has no account is told why there are no tests", async ({ page }) => {
  await says(page);
  await page.goto("/ranks");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("No rank");
  await page.getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/login");
});

/** One that counts, in the season of today. */
const examOf = (id: string, speed: number, day: string) => ({
  id,
  day,
  at: Date.parse(day),
  language: "en",
  layout: "us",
  speed,
  accuracy: 98,
  passage: false,
  counts: true,
});

test("a rank won without a network is seen when the network is back", async ({ page }) => {
  // An hour ahead of the server: the ten minutes of a text do not depend on it.
  const now = Date.now() + 3_600_000;
  await page.clock.install({ time: now });
  const day = new Date(now).toLocaleDateString("sv");
  // Moderato 1, and a first test at the speed of the next place.
  const exams = [200, 200, 200, 220].map((speed, index) => examOf(`0192-${index}`, speed, day));
  let away = false;
  let given = 0;
  const reply = (path: string, answer: (route: Route) => object) =>
    page.route(path, (route) => (away ? route.abort() : route.fulfill({ json: answer(route) })));
  await reply("**/api/info", () => ({ ...GUEST, me: ADA }));
  await reply("**/api/sync", (route) => ({
    ...nothing,
    more: false,
    again: false,
    refused: [],
    exams: exams.slice(route.request().postDataJSON().cursor),
    cursor: exams.length,
    latest: exams.length,
  }));
  await reply("**/api/exams", () => {
    given++;
    return { id: `0192-b${given}`, lines: LINES, seconds: SECONDS, valid: 600_000 };
  });
  await reply("**/api/exams/*", (route) => {
    const exam = examOf(`0192-b${given}`, given === 1 ? 150 : 220, day);
    exams.push({ ...exam, at: route.request().postDataJSON().at });
    return exams.at(-1)!;
  });
  const rank = page.getByRole("heading", { level: 2 });
  const write = async () => {
    await expect(field(page)).toBeFocused();
    await page.keyboard.type(LINES.slice(0, 7).join(" "));
    await over(page);
  };

  await page.goto("/ranks");
  await expect(rank).toHaveText("Moderato\u00A01");
  await page.keyboard.press("Space");
  await write();
  await expect(title(page)).toHaveText("30 words a minute");
  // The next one begins at once.
  await page.clock.fastForward(1000);
  await page.keyboard.press("Space");
  await expect.poll(() => given).toBe(2);
  away = true;
  await write();
  await expect(title(page)).toHaveText("The test is over");
  await page.keyboard.press("Escape");
  await expect(page.getByText("Your last test hasn’t reached the server yet.")).toBeVisible();
  await expect(rank).toHaveText("Moderato\u00A01");
  away = false;
  await page.clock.fastForward(10_000);
  await expect(rank).toHaveText("Moderato\u00A02");
});
