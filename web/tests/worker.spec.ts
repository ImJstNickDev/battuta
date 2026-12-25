import type { Page } from "@playwright/test";
import { field, lookAround, title } from "./app.ts";
import { expect, PASSWORD, test as base } from "./installation.ts";
import { Versions } from "./versions.ts";

/** Somebody who has just signed in, on a server that can go away and come back newer. */
const test = base.extend<{ versions: Versions }>({
  versions: async ({ installation, context }, use) => {
    await installation.own();
    const versions = await Versions.open(installation.address);
    const data = { name: "Olga", password: PASSWORD };
    const answer = await context.request.post(`${versions.address}/api/login`, { data });
    expect(answer.ok()).toBe(true);
    // The questions of the first visit have their own tests.
    await lookAround(context);
    await use(versions);
    versions.close();
  },
});
// Wide enough for every page of the header.
test.use({ serviceWorkers: "allow", viewport: { width: 1600, height: 900 } });

/** The files that the worker keeps. */
const files = (page: Page): Promise<string[]> =>
  page.evaluate(async () => {
    const names = await caches.keys();
    const kept = await Promise.all(names.map(async (name) => (await caches.open(name)).keys()));
    return kept.flat().map(({ url }) => url);
  });

/** The worker has taken over, and the coming stops are here. */
async function served(page: Page): Promise<void> {
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await expect.poll(async () => (await files(page)).join()).toContain("/words-rare-");
}

/** Bytes that the worker has still to take. It answers one question after the other. */
const missing = (page: Page): Promise<number> =>
  page.evaluate(async () => {
    const { active } = await navigator.serviceWorker.ready;
    return new Promise<number>((resolve) => {
      const { port1, port2 } = new MessageChannel();
      port1.addEventListener("message", ({ data }) => resolve(data.missing));
      port1.start();
      active?.postMessage({ kind: "held" }, [port2]);
    });
  });

const script = (page: Page) => page.locator("script[src]").first().getAttribute("src");
const news = (page: Page, text: string) => page.getByRole("banner").getByText(text);

/** The browser finds a newer app, and takes its files for as long as they need. */
async function update(page: Page, versions: Versions): Promise<void> {
  versions.updated = true;
  const busy = () =>
    page.evaluate(async () => {
      const { installing, waiting } = await navigator.serviceWorker.ready;
      return Boolean(installing ?? waiting);
    });
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.ready).update();
  });
  await expect.poll(busy).toBe(false);
}

/** With the space bar. A page that has just come does not listen: a space too many is a habit. */
const goOn = async (page: Page, to: RegExp): Promise<void> => {
  await expect(async () => {
    await page.keyboard.press("Space");
    await expect(page).toHaveURL(to, { timeout: 100 });
  }).toPass({ intervals: [400] });
};

async function typeStop(page: Page): Promise<void> {
  await expect(field(page)).toBeFocused();
  // The echo has its words only in the lines that the ball goes over.
  const lines = await page.locator(".light p").allTextContents();
  await page.keyboard.insertText(lines.join(""));
  await expect(field(page)).toHaveCount(0);
}

test("a whole day without a network reaches the server", async ({ context, page, versions }) => {
  test.slow();
  await page.goto(versions.address);
  await served(page);

  versions.down = true;
  await context.setOffline(true);
  await goOn(page, /fj\.1$/u);
  for (const next of [/fj\.2$/u, /fj\.3$/u, /fj\.4$/u]) {
    await typeStop(page);
    await goOn(page, next);
  }
  await page.close();

  const evening = await context.newPage();
  await evening.goto(versions.address);
  await expect(news(evening, "The server isn’t answering")).toBeVisible();
  await goOn(evening, /fj\.4$/u);
  await expect(field(evening)).toBeFocused();
  await evening.keyboard.press("Escape");

  versions.down = false;
  await context.setOffline(false);
  await expect(news(evening, "The server is back")).toBeVisible();
  const facts = await context.request.get(`${versions.address}/api/export`);
  const { runs }: { runs: { place: string }[] } = await facts.json();
  expect(runs.map(({ place }) => place)).toEqual(["stop:en.fj.1", "stop:en.fj.2", "stop:en.fj.3"]);
});

for (const lost of ["/sw.js", "/looks/ball.lemon.svg"]) {
  test(`without a network half way (${lost}) it begins again`, async ({
    context,
    page,
    versions,
  }) => {
    versions.lost = lost;
    await page.goto(`${versions.address}/settings/data`);
    await expect.poll(() => versions.asked).toContain(lost);
    await context.setOffline(true);
    await expect(news(page, "The server isn’t answering")).toBeVisible();
    versions.lost = "";
    await context.setOffline(false);
    await served(page);
    await expect(page.getByText("Battuta works offline")).toBeVisible();
  });
}

test("a book that somebody has begun is here to the last chapter", async ({ page, versions }) => {
  await page.goto(versions.address);
  await served(page);
  await page.goto(`${versions.address}/book/en.alice`);
  await goOn(page, /type\/book/u);
  await expect(field(page)).toBeFocused();
  // Its chapters are the only files named after a number.
  const chapters = async () =>
    new Set((await files(page)).flatMap((url) => /\/assets\/(\d+)-/u.exec(url)?.[1] ?? [])).size;
  await expect.poll(chapters).toBe(12);

  versions.down = true;
  await page.goto(`${versions.address}/book/en.alice`);
  await page.getByRole("radio", { name: "Alice’s Evidence" }).check();
  await goOn(page, /type\/book/u);
  await expect(field(page)).toBeFocused();
});

test("pages that were never opened are here, or say why they are not", async ({
  page,
  versions,
}) => {
  await page.goto(versions.address);
  await served(page);
  versions.down = true;
  await page.getByRole("link", { name: "Shop" }).click();
  await expect(title(page)).toHaveText("You have 0 points");
  await page.getByRole("button", { name: "Colors" }).click();
  const ground = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  const plain = await ground();
  await page.getByRole("button", { name: /^Chalk/u }).click();
  await expect.poll(ground).not.toBe(plain);
  // What can be bought is a file without a hash, that nobody has seen yet.
  expect(await page.evaluate(async () => (await fetch("/looks/ball.lemon.svg")).ok)).toBe(true);
  await page.getByRole("link", { name: "Practice", exact: true }).click();
  await goOn(page, /type\/test/u);
  await expect(field(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Admin" }).click();
  await expect(title(page)).toHaveText("There was an error");
});

test("a new version waits for the end of the stop", async ({ page, versions }) => {
  await page.goto(versions.address);
  await served(page);
  const old = await script(page);
  await goOn(page, /fj\.1$/u);
  await expect(field(page)).toBeFocused();
  await page.keyboard.type((await page.locator("#text").textContent())?.slice(0, 5) ?? "");

  await update(page, versions);
  // The page has asked the new worker before: by now it knows that there is a newer app.
  await missing(page);
  await expect(field(page)).toBeFocused();
  expect(await script(page)).toBe(old);
  const left = (await page.locator("#text").textContent())?.slice(5) ?? "";
  await page.keyboard.type(left);
  await expect(field(page)).toHaveCount(0);
  await goOn(page, /fj\.2$/u);
  await expect(field(page)).toBeFocused();
  expect(await script(page)).not.toBe(old);
  // Nobody needs the files of the version before any more.
  const versionsHere = () =>
    page.evaluate(async () => (await caches.keys()).filter((name) => name.startsWith("files-")));
  await expect.poll(versionsHere).toEqual(["files-next"]);
});

test("a new version opens without a network, with the texts that only it has", async ({
  context,
  page,
  versions,
}) => {
  // Somebody who begins far ahead: the units before are open.
  const info = await context.request.get(`${versions.address}/api/info`);
  const { me }: { me: { id: number } } = await info.json();
  const at = Date.now();
  const event = {
    id: "0196a9d0-0000-7000-8000-000000000001",
    at,
    day: new Date(at).toISOString().slice(0, 10),
    kind: "start",
    data: { language: "en", unit: "en.silent" },
  };
  await context.request.post(`${versions.address}/api/sync`, {
    data: { user: me.id, cursor: 0, count: 0, digest: 0, runs: [], events: [event], settings: [] },
  });
  await page.goto(versions.address);
  await served(page);
  const old = await script(page);
  await update(page, versions);
  versions.down = true;
  // Its sentences are in one file more, and a unit of the path reads one of the branches.
  for (const place of ["test:60s.sentences", "stop:en.apostrophe.4"]) {
    await page.goto(`${versions.address}/type/${place}`);
    await expect(field(page)).toBeFocused();
  }
  expect(await script(page)).not.toBe(old);
});

test("a new version that loses a text on its way leaves the old one in its place", async ({
  page,
  versions,
}) => {
  await page.goto(versions.address);
  await served(page);
  const old = await script(page);
  versions.lost = "/everyday-1-";
  await update(page, versions);
  versions.down = true;
  await page.goto(`${versions.address}/type/test:60s.sentences`);
  await expect(field(page)).toBeFocused();
  expect(await script(page)).toBe(old);

  versions.down = false;
  versions.lost = "";
  await update(page, versions);
  await page.goto(versions.address);
  expect(await script(page)).not.toBe(old);
});

test("a page left open finds the parts of the new version", async ({ page, versions }) => {
  await page.goto(versions.address);
  await served(page);
  versions.updated = true;
  // It was never opened, and by now the server has it under another name.
  await page.getByRole("link", { name: "Admin" }).click();
  await expect(title(page)).toHaveText("Invite somebody");
});

test("a reminder arrives with the words of the page", async ({
  page,
  context,
  versions,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "only Chromium lets a test send one");
  await context.grantPermissions(["notifications"], { origin: versions.address });
  await page.goto(versions.address);
  await served(page);
  await page.evaluate(async () => {
    const words = { title: "One stop", body: "One minute", lang: "en" };
    const cache = await caches.open("words");
    await cache.put("/reminder.json", new Response(JSON.stringify(words)));
  });
  const browser = await context.newCDPSession(page);
  const registered = new Promise<string>((resolve) => {
    browser.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
      const mine = registrations.find(({ scopeURL }) => scopeURL.startsWith(versions.address));
      if (mine) resolve(mine.registrationId);
    });
  });
  await browser.send("ServiceWorker.enable");
  await browser.send("ServiceWorker.deliverPushMessage", {
    origin: versions.address,
    registrationId: await registered,
    data: "",
  });
  const shown = () =>
    page.evaluate(async () => {
      const all = await (await navigator.serviceWorker.ready).getNotifications();
      return all.map((one) => `${one.title}: ${one.body}`);
    });
  await expect.poll(shown).toEqual(["One stop: One minute"]);
  // Whoever comes back has no use for it.
  await page.reload();
  await expect.poll(shown).toEqual([]);
});

test("a reminder comes only at the hour that somebody chooses", async ({
  page,
  context,
  versions,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "the others ask with a window of their own");
  // A browser in a test has no notification service.
  await page.addInitScript(() => {
    const endpoint = "https://fcm.googleapis.com/fcm/send/test";
    const subscription = { endpoint, unsubscribe: () => Promise.resolve(true) };
    Object.assign(PushManager.prototype, {
      subscribe: () => Promise.resolve(subscription),
      getSubscription: () => Promise.resolve(subscription),
    });
  });
  const time = async () => {
    const answer = await context.request.get(`${versions.address}/api/push`);
    const info: { time: string | null } = await answer.json();
    return info.time;
  };
  const hour = (name: string) => page.getByRole("radio", { name, exact: true });

  const browser = await context.newCDPSession(page);
  const { targetInfo } = await browser.send("Target.getTargetInfo");
  const { browserContextId } = targetInfo;
  const permit = (setting: "denied" | "prompt" | "granted") =>
    browser.send("Browser.setPermission", {
      permission: { name: "notifications" },
      setting,
      origin: versions.address,
      ...(browserContextId && { browserContextId }),
    });

  await permit("denied");
  await page.goto(`${versions.address}/settings/account`);
  await expect(page.getByText("The browser blocks notifications")).toBeVisible();
  // The page notices by itself what somebody changes in the browser.
  await permit("prompt");
  await expect(page.getByText("Your browser will ask")).toBeVisible();
  // Closed without an answer.
  await page.evaluate(() => {
    Notification.requestPermission = () => Promise.resolve("default");
  });
  await hour("7 PM").click();
  await expect(page.getByText("The browser hasn’t given permission")).toBeVisible();
  await expect(hour("Never")).toBeChecked();
  expect(await time()).toBeNull();
  await permit("granted");
  await page.evaluate(() => {
    Notification.requestPermission = () => Promise.resolve("granted");
  });
  await hour("7 PM").click();
  await expect.poll(time).toBe("19:00");
  await expect(page.getByText(/Next one: (today|tomorrow) at 7 PM/u)).toBeVisible();
  await page.reload();
  await expect(hour("7 PM")).toBeChecked();
  await hour("Never").click();
  await expect.poll(time).toBeNull();
});

test("the installed app has every page without a network", async ({ page, versions }) => {
  await page.addInitScript(() => {
    const ask = globalThis.matchMedia.bind(globalThis);
    globalThis.matchMedia = (query) =>
      ask(query === "(display-mode: standalone)" ? "(min-width: 0px)" : query);
  });
  await page.goto(versions.address);
  await expect.poll(() => missing(page), { timeout: 40_000 }).toBe(0);
  versions.down = true;
  await page.getByRole("link", { name: "Shop" }).click();
  await expect(title(page)).not.toHaveText("There was an error");
  await expect(page.locator(".stand")).toBeVisible();
});

test("every part of the app can be kept at once", async ({ page, versions }) => {
  await page.goto(`${versions.address}/settings/data`);
  await page.getByRole("button", { name: "Download the rest" }).click();
  await expect(page.getByText("Everything is downloaded")).toBeVisible();
  await expect(page.getByRole("button", { name: "Keep only what is needed" })).toBeFocused();
  versions.down = true;
  await page.getByRole("link", { name: "Speed" }).click();
  await expect(title(page)).not.toHaveText("There was an error");
  // What somebody wears has no hash in its name.
  const ball = page.evaluate(async () => (await fetch("/looks/ball.melon.svg")).ok);
  expect(await ball).toBe(true);
});
