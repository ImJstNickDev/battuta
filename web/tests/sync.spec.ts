/** The same person on two computers, with the real store of the browser and the real server. */
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { expect, PASSWORD, test } from "./installation.ts";
import { Versions } from "./versions.ts";

async function computer(browser: Browser, address: string, later = true): Promise<BrowserContext> {
  const context = await browser.newContext({ baseURL: address, locale: "en-US" });
  const data = { name: "Olga", password: PASSWORD };
  const answer = await context.request.post(`${address}/api/login`, { data });
  expect(answer.ok()).toBe(true);
  // The questions of the first visit have their own tests.
  if (later) await context.addInitScript(() => sessionStorage.setItem("battuta:later", "1"));
  return context;
}

const points = (page: Page) => page.locator("header .person").textContent();
const news = (page: Page) => page.locator("header .news");
const field = (page: Page) => page.getByLabel("Type the text here");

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
  await away.route("**/api/**", (route) => route.abort());
  await there.reload();
  await expect(news(there)).toContainText("The server isn’t answering");
  await type(there);
  await there.getByRole("button", { name: "Show as a road" }).click();
  await type(here);
  await expect.poll(async () => (await facts()).runs.length).toBe(2);

  await away.unroute("**/api/**");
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

test("a new computer says that it waits only to whoever has to wait", async ({
  browser,
  installation,
}) => {
  const { address } = installation;
  await installation.own();
  const home = await computer(browser, address);
  const here = await home.newPage();
  await here.goto("/");
  await type(here);
  const kept = async (): Promise<Facts> => (await home.request.get(`${address}/api/export`)).json();
  await expect.poll(async () => (await kept()).runs.length).toBe(1);

  const away = await computer(browser, address);
  const there = await away.newPage();
  // The first answer says that there is something: the second one is late.
  const late = Promise.withResolvers<void>();
  let asked = 0;
  await there.route("**/api/sync", async (route) => {
    asked += 1;
    if (asked === 2) await late.promise;
    await route.continue();
  });
  await there.clock.install();
  await there.clock.pauseAt(Date.now() + 1000);
  await there.goto("/");
  await expect.poll(() => asked).toBe(2);
  await expect(there.getByRole("heading", { level: 1 })).toHaveCount(0);
  await there.clock.runFor(1000);
  await expect(there.getByRole("heading", { level: 1 })).toHaveText("Downloading your exercises");
  await there.clock.resume();
  late.resolve();
  await expect(there.getByRole("button", { name: "Press space to start" })).toBeVisible();
  await Promise.all([home.close(), away.close()]);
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
