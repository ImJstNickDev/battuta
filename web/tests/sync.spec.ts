/** The same person on two computers, with the real store of the browser and the real server. */
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { field, lookAround, noServer, textOf, title } from "./app.ts";
import { expect, type Installation, PASSWORD, test } from "./installation.ts";
import { Versions } from "./versions.ts";

async function signIn(context: BrowserContext, address: string, name = "Olga"): Promise<void> {
  const data = { name, password: PASSWORD };
  const answer = await context.request.post(`${address}/api/login`, { data });
  expect(answer.ok()).toBe(true);
}

async function computer(
  browser: Browser,
  address: string,
  later = true,
  name = "Olga",
): Promise<BrowserContext> {
  const context = await browser.newContext({ baseURL: address, locale: "en-US" });
  await signIn(context, address, name);
  // The questions of the first visit have their own tests.
  if (later) await lookAround(context);
  return context;
}

const points = (page: Page) => page.locator("header .person").textContent();
const news = (page: Page) => page.locator("header .news");
const onPath = (page: Page) =>
  expect(page.getByRole("button", { name: "Press space to start" })).toBeVisible();

async function start(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Press space to start" }).click();
  await expect(field(page)).toBeFocused();
}

/** Types the stop that is waiting, and goes back to the path. */
async function type(page: Page): Promise<void> {
  await start(page);
  await page.keyboard.insertText((await page.locator(".light p").allTextContents()).join(""));
  await page.getByRole("button", { name: "Back to the path" }).click();
  await expect(page).toHaveURL(/\/$/u);
}

interface Facts {
  readonly runs: readonly { readonly id: string; readonly keys: object | null }[];
}
const ids = ({ runs }: Facts) => runs.map(({ id }) => id).toSorted();

test("two computers and an old backup lose nothing, and count nothing twice", async ({
  browser,
  installation,
}) => {
  test.slow();
  const { address } = installation;
  await installation.own();
  const [home, away] = [await computer(browser, address), await computer(browser, address)];
  const [here, there] = [await home.newPage(), await away.newPage()];
  const facts = async (): Promise<Facts> =>
    (await home.request.get(`${address}/api/export`)).json();

  await here.goto("/");
  await type(here);
  await expect.poll(async () => (await facts()).runs.length).toBe(1);
  await there.goto("/");
  expect(await points(there)).toBe(await points(here));
  const old = installation.backup();

  // One loses its network. They type the same stop, and choose different settings.
  await noServer(away);
  await there.reload();
  await expect(news(there)).toContainText("The server isn’t answering");
  await type(there);
  await there.getByRole("button", { name: "Show as a road" }).click();
  await type(here);
  await expect.poll(async () => (await facts()).runs.length).toBe(2);

  await away.unrouteAll();
  await there.reload();
  await expect.poll(async () => (await facts()).runs.length).toBe(3);
  await here.reload();
  await expect(here.getByRole("button", { name: "Show as steps" })).toBeVisible();
  await expect.poll(async () => points(here)).toBe(await points(there));
  const before = await facts();

  // The server goes back to its first day, and nobody tells the browsers.
  await installation.restore(old);
  expect((await facts()).runs).toHaveLength(1);
  await here.reload();
  await expect.poll(async () => (await facts()).runs.length).toBe(3);
  await there.reload();
  await expect.poll(async () => (await facts()).runs.every(({ keys }) => keys)).toBe(true);
  expect(ids(await facts())).toEqual(ids(before));
  expect(await points(there)).toBe(await points(here));

  // On a new computer nobody is new, not even when nothing arrives.
  const office = await computer(browser, address, false);
  await office.route("**/api/sync", (route) => route.abort());
  const desk = await office.newPage();
  await desk.goto("/");
  await expect(news(desk)).toContainText("aren’t here yet");
  await expect(desk).toHaveURL(/\/$/u);
  await office.unroute("**/api/sync");
  await desk.reload();
  await expect.poll(async () => points(desk)).toBe(await points(here));
  await Promise.all([home.close(), away.close(), office.close()]);
});

/** Olga has typed a stop on another computer. */
async function past(browser: Browser, installation: Installation): Promise<void> {
  const { address } = installation;
  await installation.own();
  const home = await computer(browser, address);
  const page = await home.newPage();
  await page.goto("/");
  await type(page);
  const kept = async (): Promise<Facts> => (await home.request.get(`${address}/api/export`)).json();
  await expect.poll(async () => (await kept()).runs.length).toBe(1);
  await home.close();
}

/** The first answer says that there is something: the second one is late, until it is let go. */
async function late(page: Page) {
  const { promise, resolve } = Promise.withResolvers<void>();
  let asked = 0;
  await page.route("**/api/sync", async (route) => {
    asked += 1;
    if (asked === 2) await promise;
    await route.continue();
  });
  return { go: resolve, asked: () => asked };
}

/** On a clock that stands still, a second goes by until the page of whoever waits is here. */
const downloads = (page: Page) =>
  expect(async () => {
    await page.clock.runFor(1000);
    // The second request can leave a moment before the page begins to count.
    await expect(title(page)).toHaveText("Downloading your exercises", { timeout: 500 });
  }).toPass();

test("a new computer says that it waits only to whoever has to wait", async ({
  browser,
  installation,
}) => {
  await past(browser, installation);
  const away = await computer(browser, installation.address);
  const there = await away.newPage();
  const { go, asked } = await late(there);
  await there.clock.install();
  await there.clock.pauseAt(Date.now() + 1000);
  await there.goto("/");
  await expect.poll(asked).toBe(2);
  await expect(title(there)).toHaveCount(0);
  await downloads(there);
  await there.clock.resume();

  // The page after it is late too, and the number stays until then.
  const { promise, resolve } = Promise.withResolvers<void>();
  const next = "**/assets/Path-*.js";
  await there.route(next, async (route) => {
    await promise;
    await route.continue();
  });
  const wanted = there.waitForRequest(next);
  go();
  await wanted;
  await expect(there.getByRole("heading", { level: 2 })).toHaveText("1");
  resolve();
  await onPath(there);
  await away.close();
});

/** Somebody comes back to this tab after what they have done in another one. */
const comeBack = (page: Page) =>
  page.evaluate(() => void document.dispatchEvent(new Event("visibilitychange")));

test("where a session has ended, whoever signs in sees nothing of the one before", async ({
  browser,
  installation,
}) => {
  await past(browser, installation);
  await installation.person("Ada");
  const { address } = installation;
  const context = await computer(browser, address, true, "Ada");
  const page = await context.newPage();
  await page.clock.install();
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Ada" })).toBeVisible();
  await context.clearCookies();
  await comeBack(page);
  await expect(title(page)).toHaveText("Sign in again");

  const { go, asked } = await late(page);
  await page.getByLabel("Name").fill("Olga");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.clock.pauseAt(Date.now() + 60_000);
  await page.keyboard.press("Enter");
  await expect.poll(asked).toBe(2);
  await expect(title(page)).toHaveText("Sign in again");
  await downloads(page);
  await expect(page.getByRole("link", { name: "Ada" })).toHaveCount(0);
  await page.clock.resume();
  go();
  await onPath(page);
  await expect(page.getByRole("link", { name: "Olga" })).toBeVisible();
  await context.close();
});

test("somebody signs in elsewhere: a page waits for their past, and a text goes on", async ({
  browser,
  installation,
}) => {
  await past(browser, installation);
  await installation.letGuestsIn();
  const { address } = installation;
  const guest = async (at: string) => {
    const context = await browser.newContext({ baseURL: address, locale: "en-US" });
    await lookAround(context);
    const page = await context.newPage();
    await page.clock.install();
    await page.goto(at);
    return page;
  };
  /** A second later the past is still on its way. */
  const signInElsewhere = async (page: Page) => {
    const { go, asked } = await late(page);
    await signIn(page.context(), address);
    await page.clock.pauseAt(Date.now() + 60_000);
    await comeBack(page);
    await expect.poll(asked).toBe(2);
    await page.clock.runFor(1000);
    await page.clock.resume();
    return go;
  };

  const path = await guest("/");
  await onPath(path);
  const goOn = await signInElsewhere(path);
  await expect(title(path)).toHaveText("Downloading your exercises");
  goOn();
  await onPath(path);

  const lesson = await guest("/type/stop:en.fj.1");
  const text = await textOf(lesson);
  await lesson.keyboard.type(text.slice(0, 10));
  const goAlong = await signInElsewhere(lesson);
  const answer = lesson.waitForResponse("**/api/sync");
  goAlong();
  await (await answer).finished();
  await lesson.keyboard.type(text.slice(10));
  await lesson.getByRole("button", { name: "Back to the path" }).click();
  await expect(lesson.getByRole("link", { name: "Olga" })).toBeVisible();
  await Promise.all([path.context().close(), lesson.context().close()]);
});

test("an update in the middle of a stop, where no worker keeps the old parts", async ({
  browser,
  installation,
}) => {
  await installation.own();
  const versions = await Versions.open(installation.address);
  const context = await computer(browser, versions.address);
  const page = await context.newPage();
  const script = () => page.locator("script[src]").first().getAttribute("src");
  await page.goto("/");
  const old = await script();
  await start(page);
  versions.updated = true;
  await page.keyboard.insertText((await page.locator(".light p").allTextContents()).join(""));
  // The page of the end is gone with the old app: the path has the stars all the same.
  await expect(page.getByRole("button", { name: /stars? out of 3/u })).toBeVisible();
  expect(await script()).not.toBe(old);

  versions.updated = false;
  // Now the parts of the page on the screen are the ones that are gone.
  await start(page);
  await context.close();
  versions.close();
});
