/** Somebody who wants more than their own: from another site, with a disguise, after being shut out. */
import { once } from "node:events";
import { createServer } from "node:http";
import { enter, expect, PASSWORD, test } from "./installation.ts";

test("another site does nothing in the name of whoever visits it", async ({
  browser,
  installation,
}) => {
  await installation.own();
  const page = await enter(browser, installation, "Olga");
  const { address } = installation;
  // The same computer under another name is another site. Chromium lets it ask only because a real
  // server on this computer gave the page.
  const evil = createServer((_, answer) => {
    answer.setHeader("content-type", "text/html").end("<!doctype html><title>Evil</title>");
  }).listen(0, "127.0.0.1");
  await once(evil, "listening");
  const at = evil.address();
  const site = `http://127.0.0.1:${typeof at === "object" ? at?.port : ""}`;

  await page.goto(site);
  const heard = await page.evaluate(async (base) => {
    const post = { method: "POST", credentials: "include", body: "{}" } as const;
    const json = { "content-type": "application/json" };
    const tries = [
      fetch(`${base}/api/export`, { credentials: "include" }),
      fetch(`${base}/api/logout`, { ...post, mode: "no-cors" }),
      fetch(`${base}/api/logout`, { ...post, headers: json }),
    ];
    const answers = await Promise.allSettled(tries);
    const socket = new WebSocket(`${base.replace("http", "ws")}/api/races/bcdfg`);
    const line = await new Promise<string>((resolve) => {
      socket.addEventListener("open", () => resolve("open"));
      socket.addEventListener("error", () => resolve("refused"));
    });
    return [...answers.map(({ status }) => status), line];
  }, address);
  expect(heard).toEqual(["rejected", "rejected", "rejected", "refused"]);

  // Going there takes the cookie along, and the browser says from where.
  for (const [method, path] of [
    ["get", "/api/export"],
    ["post", "/api/logout"],
  ] as const) {
    await page.goto(site);
    const answer = page.waitForResponse((one) => one.url().startsWith(address + path));
    await page.evaluate(
      ([how, where]) => {
        const form = document.body.appendChild(document.createElement("form"));
        Object.assign(form, { method: how, action: where, enctype: "text/plain" });
        form.submit();
      },
      [method, address + path] as const,
    );
    expect((await answer).status(), path).toBe(403);
    await page.waitForURL((url) => url.href.startsWith(address + path));
  }

  await page.goto(`${address}/settings/account`);
  await expect(page.getByRole("button", { name: "Sign out", exact: true })).toBeVisible();
  evil.close();
});

test("nobody joins with a name that looks like another one", async ({ page, installation }) => {
  await installation.own();
  await page.goto(await installation.invite());
  const [name, password] = [
    page.getByRole("textbox", { name: "Name" }),
    page.getByLabel("Password"),
  ];
  for (const [disguise, said] of [
    ["0lga", "very like it"],
    // The last one is Cyrillic.
    ["Olgа", "letters of one alphabet"],
  ] as const) {
    await name.fill(disguise);
    await page.keyboard.press("Enter");
    await expect(password).toBeFocused();
    await password.fill(PASSWORD);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert")).toContainText(said);
  }
});

test("whoever is suspended is outside at the next page", async ({ browser, installation }) => {
  await installation.own();
  const ada = await installation.person("Ada");
  const page = await enter(browser, installation, "Ada");
  await page.goto("/settings/account");
  await expect(page.getByRole("button", { name: "Sign out", exact: true })).toBeVisible();
  expect((await installation.change(ada, { suspended: true })).status).toBe(200);
  await page.goto("/rivals/duels");
  await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
});

test("nonsense that somebody wears breaks no page", async ({ browser, installation }) => {
  await installation.own();
  const user = await installation.person("Ada");
  const ada = await enter(browser, installation, "Ada");
  const [cookie] = await ada.context().cookies();
  const settings = ["ball", "title", "plate", "colours", "typeface", "trail"].map((key) => ({
    key,
    value: `${key}.constructor`,
    at: Date.now(),
  }));
  const sent = { user, cursor: 0, count: 0, digest: 0, runs: [], events: [], settings };
  const answer = await installation.ask("/sync", sent, `${cookie?.name}=${cookie?.value}`);
  expect(answer.status).toBe(200);

  await ada.goto("/rivals/race");
  await ada.getByRole("button", { name: "Press space" }).waitFor();
  await ada.keyboard.press("Space");
  await expect(ada.getByRole("heading", { level: 1 })).toHaveText("You’re the only one");
  const olga = await enter(browser, installation, "Olga");
  await olga.goto(new URL(ada.url()).pathname);
  for (const page of [ada, olga])
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("There are 2 of you");
});

test("nobody finds a race by trying codes", async ({ browser, installation }) => {
  await installation.own();
  await installation.person("Ada");
  const ada = await enter(browser, installation, "Ada");
  const title = ada.getByRole("heading", { level: 1 });
  for (const letter of "bcdfg") {
    await ada.goto(`/race/bbbb${letter}`);
    await expect(title).toHaveText("This room doesn’t exist");
  }
  await ada.goto("/race/bbbbh");
  await expect(title).toHaveText("Too many wrong codes");
  // Whoever opens a room still gets in, and so do the others.
  const olga = await enter(browser, installation, "Olga");
  await olga.goto("/rivals/race");
  await olga.getByRole("button", { name: "Press space" }).waitFor();
  await olga.keyboard.press("Space");
  await expect(olga.getByRole("heading", { level: 1 })).toHaveText("You’re the only one");
});
