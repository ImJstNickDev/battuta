import type { Page } from "@playwright/test";
import { expect, type Installation, PASSWORD, test } from "./installation.ts";

const HOUR = 3_600_000;

// The browser may run somewhere else than the tests, and here the days have to be the same.
test.use({ timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone });

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const field = (page: Page) => page.getByLabel(/^Type the (text here|falling words)$/);
/** All that is left to type. */
const text = (page: Page) =>
  page.evaluate(() => {
    const cells = [...document.querySelectorAll(".light span")];
    const now = cells.findIndex((cell) => cell.classList.contains("now"));
    return cells.slice(now).map((cell) => cell.textContent);
  });

async function typeAll(page: Page): Promise<void> {
  for (let left = await text(page); left.length > 1; left = await text(page))
    await page.keyboard.type(left.join(""));
}

const two = (number: number) => String(number).padStart(2, "0");

/** A stop of some days ago, as another browser would send it. */
function stop(ago: number) {
  const at = Date.now() - 24 * HOUR * ago;
  const local = new Date(at);
  return {
    id: `0196a9d0-0000-7000-8000-00000000000${ago}`,
    at,
    day: `${local.getFullYear()}-${two(local.getMonth() + 1)}-${two(local.getDate())}`,
    place: "stop:en.fj.1",
    language: "en",
    layout: "us",
    lines: ["fj fj"],
    glue: " ",
    manner: "stop",
    score: { version: 1, typed: 5, right: 5, kept: 5, time: 1000 },
    grain: 1,
  };
}

/** Ada, signed in here, and a way to send what she types on her other computer. */
async function ada(page: Page, installation: Installation) {
  await installation.own();
  const user = await installation.person("Ada");
  const post = async (path: string, data: object) => {
    const headers = { origin: installation.address };
    const answer = await page.request.post(`${installation.address}/api${path}`, { headers, data });
    expect(answer.ok()).toBe(true);
  };
  await post("/login", { name: "Ada", password: PASSWORD });
  return (runs: readonly object[]) =>
    post("/sync", { user, cursor: 0, count: 0, digest: 0, runs, events: [], settings: [] });
}

test("whoever has missed yesterday can save the days, start again, and think again", async ({
  page,
  installation,
}) => {
  const send = await ada(page, installation);
  await send([4, 3, 2].map(stop));

  await page.goto(installation.address);
  await expect(title(page)).toHaveText("Save your 3 days in a row");
  await page.getByRole("button", { name: "Start again from today" }).click();
  await expect(title(page)).toBeFocused();
  await expect(page.getByText("Your record: 3 days in a row")).toBeVisible();
  // It does not ask twice in a day, and it does not close the door either.
  await page.reload();
  await page.getByRole("link", { name: "Save the 3 days before" }).click();
  await expect(field(page)).toBeFocused();
  await expect(page.getByText("Reach the end to save").first()).toBeVisible();
});

test("a stop done on another computer moves the ball of the page that is open", async ({
  page,
  installation,
}) => {
  const send = await ada(page, installation);
  // Whoever has never typed would be asked what to learn.
  await send([{ ...stop(5), place: "game:echo.1" }]);
  await page.goto(installation.address);
  const now = page.locator(".step.now");
  await expect(now).toContainText("Keys");
  await send([stop(0)]);
  await page.evaluate(() => dispatchEvent(new Event("online")));
  await expect(now).toContainText("Groups");
  await expect(page.getByText("1 day in a row", { exact: true })).toBeVisible();
  await page.keyboard.press("Space");
  await expect(page).toHaveURL(/stop:en\.fj\.2$/);
});

test("a stop begun before midnight belongs to its day", async ({ page, installation }) => {
  await installation.own();
  await installation.letGuestsIn();
  await page.clock.install({ time: new Date(2026, 9, 25, 23, 59, 50) });
  await page.goto(`${installation.address}/type/stop:en.fj.1`);
  await field(page).waitFor();
  await page.keyboard.type("f");
  await page.clock.fastForward(15_000);
  await typeAll(page);
  await expect(title(page)).toHaveText("First stop!");
  await page.clock.runFor(3000);
  await page.keyboard.press("Space");
  await expect(title(page)).toHaveText("The first day!");
  await expect(page.getByText(/^If you finish a stop today too/)).toBeVisible();
});

test("a rain left alone is not a day done", async ({ page, installation }) => {
  await installation.own();
  await installation.letGuestsIn();
  await page.clock.install();
  await page.goto(`${installation.address}/type/game:rain.1`);
  await field(page).waitFor();
  await page.keyboard.type((await page.locator("[data-drop]").first().innerText()).charAt(0));
  await page.clock.runFor(91_000);
  await expect(page).toHaveURL(`${installation.address}/free`);
  await page.goto(installation.address);
  // Here nobody has typed yet.
  await expect(page).toHaveURL(`${installation.address}/start`);
});

test("with a wrong clock nobody counts the days", async ({ page, installation }) => {
  const send = await ada(page, installation);
  await send([2, 1, 0].map(stop));
  let wrong = 0;
  await page.route("**/api/info", async (route) => {
    const response = await route.fetch();
    const info: { now: number } = await response.json();
    await route.fulfill({ response, json: { ...info, now: info.now + wrong } });
  });
  await page.goto(installation.address);
  await expect(page.getByText("3 days in a row").first()).toBeVisible();
  wrong = 72 * HOUR;
  await page.reload();
  await expect(page.locator("header")).toContainText("is 3 days behind");
  await expect(page.getByRole("button", { name: /Press space to start/u })).toBeVisible();
  await expect(page.getByText("3 days in a row")).toHaveCount(0);
  await expect(page.getByRole("list").filter({ hasText: "today" })).toHaveCount(0);
});
