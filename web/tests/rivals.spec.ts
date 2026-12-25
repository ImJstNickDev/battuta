import type { Page, WebSocketRoute } from "@playwright/test";
import { enter, expect, test } from "./installation.ts";
import { plays } from "./sound.ts";

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const field = (page: Page) => page.getByLabel("Type the text here");

/** As fingers do: a machine gets no place. Both take some milliseconds more than they are told. */
async function byHand(page: Page, text: string): Promise<void> {
  await field(page).focus();
  for (const character of text) {
    await page.keyboard.press(character === " " ? "Space" : character, {
      delay: 5 + 20 * Math.random(),
    });
    await page.waitForTimeout(12 + 35 * Math.random());
  }
}

/** All of it, as who listens finds it. */
const textOf = async (page: Page): Promise<string> =>
  (await page.locator("#text").textContent()) ?? "";

test("a guest has the challenge of the week, and hears what needs an account", async ({
  page,
  installation,
}) => {
  await installation.own();
  await installation.letGuestsIn();
  await page.goto(`${installation.address}/rivals`);
  await expect(title(page)).toHaveText("Win a pause");
  await expect(page.getByText("need an account")).toBeVisible();
  await expect(page.getByRole("link", { name: "Live race" })).toHaveCount(0);
  // On a phone the steps have the rest of the window, also without the list of links above them.
  await page.setViewportSize({ width: 390, height: 844 });
  const step = page.locator(".strike");
  await expect.poll(async () => (await step.boundingBox())?.height).toBeGreaterThan(200);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.keyboard.press("Space");
  await expect(field(page)).toBeFocused();
  await expect(page).toHaveURL(/\/type\/hard:en\.\d{4}-W\d\d$/u);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/rivals$/u);
  // Somebody has sent them the address of a race.
  await page.goto(`${installation.address}/race/bcdfg`);
  await expect(title(page)).toHaveText("You need an account");
});

test("a challenge goes to somebody with a text, and comes back with who was faster", async ({
  browser,
  installation,
}) => {
  test.slow();
  await installation.own();
  for (const name of ["Rosa", "Milo"]) await installation.person(name);
  const rosa = await enter(browser, installation, "Rosa");
  // Whoever has no text yet types one, and is back where they were.
  await rosa.goto("/rivals/duels");
  await rosa.getByRole("button", { name: "Press space to take the test" }).waitFor();
  await rosa.keyboard.press("Space");
  await byHand(rosa, await textOf(rosa));
  await rosa.getByRole("textbox").fill("nobody here");
  await rosa.keyboard.press("Enter");
  await expect(rosa.getByRole("alert")).toBeVisible();
  await rosa.getByRole("textbox").fill("milo");
  await rosa.keyboard.press("Enter");
  await expect(rosa.getByText("Challenge sent to Milo")).toBeVisible();

  const milo = await enter(browser, installation, "Milo");
  // The text of the week has the whole alphabet: whoever begins today has something else first.
  await rosa.goto("/rivals");
  await expect(rosa.locator(".strike")).toContainText("Live race");
  // The header and the first step of the challenges say so.
  await milo.goto("/rivals");
  await expect(
    milo.getByRole("link", { name: /^Challenges\s?, you have a challenge$/u }),
  ).toBeVisible();
  await expect(milo.locator(".strike")).toContainText("Rosa has challenged you");
  await milo.goto("/rivals/duels");
  await expect(title(milo)).toHaveText("Rosa has challenged you");
  // Whoever would rather send one first does not lose sight of the one that waits.
  await milo.getByRole("button", { name: "Challenge somebody" }).click();
  await expect(title(milo)).toHaveText("Challenge somebody");
  await expect(milo.getByRole("link", { name: "Answer" })).toBeVisible();
  await milo.reload();
  await milo.getByRole("button", { name: "Press space to answer" }).waitFor();
  await milo.keyboard.press("Space");
  await milo.getByRole("button", { name: "Press space to start" }).waitFor();
  await milo.keyboard.press("Space");
  await milo.waitForTimeout(3000);
  await byHand(milo, await textOf(milo));
  await expect(title(milo)).toHaveText(/^(?:Rosa won|You won|It’s a draw)/u);
  await expect(milo.getByRole("link", { name: "Challenges", exact: true })).toBeVisible();
  // Whoever sent it finds the answer on the first page.
  await rosa.goto("/rivals");
  await expect(rosa.getByRole("link", { name: /Milo/u })).toBeVisible();
  await rosa.goto("/rivals/duels");
  await expect(rosa.getByRole("heading", { name: "Finished" })).toBeVisible();
});

/** What the browser of somebody with an account has written down. */
const written = (page: Page, key: string) =>
  page.evaluate(async (id) => {
    const names = (await indexedDB.databases()).map(({ name = "" }) => name);
    const opening = indexedDB.open(names.find((name) => /^battuta-(?!guest)/u.test(name)) ?? "");
    await new Promise((resolve) => (opening.onsuccess = resolve));
    const reading = opening.result.transaction("settings").objectStore("settings").get(id);
    await new Promise((resolve) => (reading.onsuccess = resolve));
    opening.result.close();
    return reading.result?.value;
  }, key);

test("two people race in a room, also when the network goes away for a moment", async ({
  browser,
  installation,
}) => {
  test.slow();
  await installation.own();
  for (const name of ["Rosa", "Milo"]) await installation.person(name);
  const rosa = await enter(browser, installation, "Rosa");
  await rosa.goto("/settings/play");
  const sound = rosa.getByRole("radiogroup", { name: "Sound at the end of a stop" });
  await sound.getByRole("radio", { name: "Yes" }).check();
  // Whoever leaves the page at once does not wait for the disk.
  await expect.poll(() => written(rosa, "sounds")).toMatchObject({ end: true });
  await rosa.addInitScript(() => {
    // oxlint-disable-next-line typescript/unbound-method -- called with `this` below
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (when) {
      document.documentElement.dataset["heard"] = "yes";
      start.call(this, when);
    };
  });
  let rooms = 0;
  rosa.on("request", (request) => (rooms += Number(request.url().endsWith("/api/races"))));
  await rosa.goto("/rivals/race");
  await rosa.getByRole("button", { name: "Press space to open a room" }).waitFor();
  await rosa.keyboard.press("Space");
  await rosa.keyboard.press("Space");
  await expect(title(rosa)).toHaveText("You’re the only one");
  expect(rooms).toBe(1);
  const { pathname } = new URL(rosa.url());

  const milo = await enter(browser, installation, "Milo");
  const lines: WebSocketRoute[] = [];
  await milo.routeWebSocket(/\/api\/races\//u, (line) => {
    lines.push(line, line.connectToServer());
  });
  // The code as somebody reads it aloud.
  await milo.goto("/rivals/race");
  await milo.getByRole("button", { name: "Press space to open a room" }).waitFor();
  const said = Array.from(pathname.replace("/race/", "").toUpperCase()).join(" ");
  await milo.keyboard.type(said, { delay: 20 });
  await expect(milo.getByRole("button", { name: "Press space to join" })).toBeVisible();
  await milo.keyboard.press("Space");
  await expect(title(milo)).toHaveText("There are 2 of you");
  await expect(title(rosa)).toHaveText("There are 2 of you");
  await expect(milo.getByRole("button", { name: "Press space" })).toHaveCount(0);

  await rosa.keyboard.press("Space");
  await expect(field(rosa)).toBeFocused();
  // Too early: it is not a letter.
  await rosa.keyboard.press("q");
  await expect(rosa.locator(".wait")).toHaveCount(0);
  await expect(milo.locator(".wait")).toHaveCount(0);
  const text = await textOf(rosa);
  expect(await textOf(milo)).toBe(text);
  await Promise.all([
    byHand(rosa, text),
    (async () => {
      await byHand(milo, text.slice(0, 40));
      // Any number but 1000, which says goodbye.
      for (const line of lines) await line.close({ code: 3000 });
      await byHand(milo, text.slice(40, 60));
      // Once the network is back the page asks again who is there. The text stays where it is.
      await milo.context().setOffline(true);
      await byHand(milo, text.slice(60, 80));
      await milo.context().setOffline(false);
      await byHand(milo, text.slice(80));
    })(),
  ]);
  for (const page of [rosa, milo])
    await expect(title(page)).toHaveText(/^(?:First|Second) place$/u, { timeout: 15_000 });
  await expect(rosa.getByRole("listitem").filter({ hasText: "words a minute" })).toHaveCount(2);
  for (const page of [rosa, milo])
    await expect(page.getByText("100 letters right out of 100")).toBeVisible();
  // Whoever wants the sound of an end has it here too.
  if (await plays(rosa)) await expect(rosa.locator("html")).toHaveAttribute("data-heard", "yes");

  // For a moment the bar does nothing: somebody may still be typing.
  await rosa.waitForTimeout(1500);
  await rosa.keyboard.press("Space");
  await expect(field(milo)).toBeFocused();
  await expect(milo.locator(".wait")).toHaveCount(0);
  const other = await textOf(milo);
  expect(other).not.toBe(text);

  // The server is started again, and its rooms are gone: the hands go on, and so does the run.
  await byHand(milo, other.slice(0, 20));
  await installation.stop();
  await installation.start();
  await byHand(milo, other.slice(20));
  await expect(title(milo)).toHaveText("The room has closed");
  await milo.goto("/");
  await expect(milo.locator("header .person")).toContainText("points");
  const { runs } = await (await milo.request.get(`${installation.address}/api/export`)).json();
  expect(runs).toHaveLength(2);
});

test("a phone watches the race, until it has a keyboard", async ({ browser, installation }) => {
  await installation.own();
  const longest = "WWWWilhelminaConstantina";
  for (const name of ["Rosa", longest]) await installation.person(name);
  const rosa = await enter(browser, installation, "Rosa");
  await rosa.goto("/rivals/race");
  await rosa.getByRole("button", { name: "Press space to open a room" }).waitFor();
  await rosa.keyboard.press("Space");
  await expect(title(rosa)).toHaveText("You’re the only one");

  const small = { hasTouch: true, viewport: { width: 320, height: 640 } };
  const phone = await enter(browser, installation, longest, small);
  await phone.goto(new URL(rosa.url()).pathname);
  await expect(title(phone)).toHaveText("There are 2 of you");
  // A long name does not push the last lane out of the window.
  const last = phone.getByRole("list", { name: "Live race" }).locator(".lane").last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 1 });

  await expect(title(rosa)).toHaveText("There are 2 of you");
  await rosa.keyboard.press("Space");
  await expect(title(phone)).toHaveText("Live race");
  await expect(phone.getByText("You need a real keyboard to type")).toBeVisible();
  await expect(field(phone)).toHaveCount(0);
  await phone.keyboard.press("Shift");
  await expect(field(phone)).toBeFocused();
});

test("the leaderboards show nobody who has not joined, and let everybody out", async ({
  browser,
  installation,
}) => {
  test.slow();
  await installation.own();
  const rosa = await installation.person("Rosa");
  const page = await enter(browser, installation, "Rosa");
  await page.goto("/type/stop:en.fj.1");
  await byHand(page, await textOf(page));
  await expect(page.getByRole("button", { name: "Press space" })).toBeVisible();
  await page.goto("/rivals/boards");
  await page.getByRole("button", { name: "Press space" }).waitFor();
  await page.keyboard.press("Space");
  await expect(title(page)).toHaveText("You’re the only one");
  await expect(page.getByRole("listitem").getByText("Rosa")).toBeVisible();
  // The button is gone: the keyboard goes on from the title.
  await expect(title(page)).toBeFocused();
  // On a phone a name stays in one piece beside a long result.
  await page.setViewportSize({ width: 390, height: 844 });
  const person = {
    name: "Rosa",
    ball: "plain",
    colours: "plain",
    title: "title.head",
    plate: "plain",
  };
  const rows = Array.from({ length: 9 }, (_, index) => ({
    place: index + 1,
    person: { ...person, name: index === 0 ? "Rosa" : `Giulietta${index}` },
    me: index === 0,
    value: 400,
    standing: { rank: 5, division: 2 },
  }));
  const people = { rank: 9, week: 9, streak: 9 };
  await page.route(/\/api\/boards/u, async (route) => {
    await route.fulfill({
      json: { season: "2026-Q4", people, rank: rows, week: rows, streak: rows },
    });
  });
  await page.reload();
  await page.getByRole("radio", { name: "Rank" }).check();
  await page.getByRole("button", { name: "See everybody" }).click();
  const name = page.getByText("Giulietta1", { exact: true });
  await expect(name).toBeVisible();
  expect((await name.boundingBox())?.height).toBeLessThan(30);
  await page.unroute(/\/api\/boards/u);
  // An administrator takes her out, and lets her back in.
  await installation.change(rosa, { unlisted: true });
  await page.reload();
  await expect(title(page)).toHaveText("You’re not in the leaderboards");
  await installation.change(rosa, { unlisted: false });
  await page.reload();
  await page.getByRole("button", { name: "Leave the leaderboards" }).click();
  await expect(title(page)).toHaveText("Join the leaderboards?");
  // The server hears it too, and the others see them no more.
  const status = () => page.evaluate(async () => (await fetch("/api/boards?language=en")).status);
  await expect.poll(status).toBe(403);
});
