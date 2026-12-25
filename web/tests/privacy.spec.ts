/** Somebody who trusts nobody: what they erase is gone, from here, from the server and for the others. */
import type { Page } from "@playwright/test";
import { expect, type Installation, PASSWORD, test } from "./installation.ts";

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();

const SECRET = "The safe opens with nine seven two.";

async function signIn(page: Page, { address }: Installation): Promise<void> {
  await page.goto(`${address}/login`);
  await page.getByRole("textbox", { name: "Name" }).fill("Zoe");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.keyboard.press("Enter");
}

/** Everything that this browser keeps of whoever has an account. */
const kept = (page: Page): Promise<string> =>
  page.evaluate(async () => {
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- the page has only this function
    const done = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve) => (request.onsuccess = () => resolve(request.result)));
    const found: unknown[] = [];
    for (const { name = "" } of await indexedDB.databases()) {
      if (!/\d/u.test(name)) continue;
      const db = await done(indexedDB.open(name));
      for (const table of db.objectStoreNames)
        found.push(table, await done(db.transaction(table).objectStore(table).getAll()));
      db.close();
    }
    return found.length > 0 ? JSON.stringify(found) : "";
  });

const copy = (page: Page): Promise<string> =>
  page.evaluate(async () => (await fetch("/api/export")).text());

test("nobody reads what somebody has typed, and what they erase is gone", async ({
  page,
  installation,
}) => {
  const outside: string[] = [];
  page.on("request", (request) => {
    if (!/^(?:data|blob):/u.test(request.url()) && !request.url().startsWith(installation.address))
      outside.push(request.url());
  });
  await page.addInitScript(() => sessionStorage.setItem("battuta:later", "1"));
  await installation.own();

  // Before giving a name, they read what is kept. The invite is still there.
  await page.goto(await installation.invite());
  await page.getByRole("link", { name: "Privacy" }).click();
  await expect(title(page)).toHaveText("Your data on Battuta");
  await page.goBack();
  await expect(page.getByRole("textbox", { name: "Name" })).toBeVisible();

  const zoe = await installation.person("Zoe");
  await signIn(page, installation);
  await expect(page.getByRole("link", { name: "Zoe" })).toBeVisible();

  // A title that turns the page around, and a text that would run.
  await page.goto(`${installation.address}/free/text`);
  await page.getByLabel("Or paste it here").fill(`<img src=x onerror="hacked=1"> ${SECRET}`);
  await page.getByLabel("Title").fill("\u202e<b>Diary</b>\u200b");
  await press(page, "Add this text");
  await expect(title(page)).toHaveText("<b>Diary</b>");
  const own = page.url();
  // The title is there before the text has been read.
  await expect(page.getByRole("button", { name: /^Press space/u })).toBeVisible();
  await page.keyboard.press("Space");
  await page.locator(".light .now").waitFor();
  await page.keyboard.type((await page.locator(".light .sheet").textContent()) ?? "");
  await expect.poll(() => copy(page)).toContain('"place":"text:');
  expect(await copy(page)).toContain('"safe opens with nine');
  expect(await page.evaluate(() => "hacked" in globalThis)).toBe(false);

  // It is nobody else's: there is nothing to send.
  await page.goto(`${installation.address}/rivals/duels`);
  await expect(page.getByText("Take a speed test first")).toBeVisible();

  await page.goto(own);
  await press(page, "Remove");
  await press(page, "Remove the text");
  await expect.poll(() => copy(page)).not.toContain("safe opens");
  expect(await copy(page)).toContain('"place":"text:');
  expect(await kept(page)).not.toContain("safe opens");

  // Whoever made a link could have come in with it: the person is told, once.
  const link = await installation.reset(zoe);
  await installation.ask("/reset", { token: link.split("#")[1], password: PASSWORD });
  await page.context().clearCookies();
  await page.goto(installation.address);
  await signIn(page, installation);
  await expect(page).toHaveURL(/\/settings\/account$/u);
  await expect(page.getByText(/created by Olga/u)).toBeInViewport();

  // Another tab does not go on showing who was here.
  const other = await page.context().newPage();
  await other.goto(installation.address);
  await expect(other.getByRole("link", { name: "Zoe" })).toBeVisible();

  await press(page, "Sign out");
  await expect(title(page)).toHaveText("Sign in to Battuta");
  await expect.poll(() => kept(page)).toBe("");
  await expect(title(other)).toHaveText("Sign in to Battuta");
  expect(outside).toEqual([]);
});
