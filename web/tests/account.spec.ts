import type { Page } from "@playwright/test";
import { expect, PASSWORD, test } from "./installation.ts";

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const name = (page: Page) => page.getByRole("textbox", { name: "Name" });
const password = (page: Page) => page.getByLabel("Password", { exact: true });
async function signIn(page: Page, who: string): Promise<void> {
  await name(page).fill(who);
  await password(page).fill(PASSWORD);
  await page.keyboard.press("Enter");
}

/** Whoever has never typed meets the questions of the first visit, unless they are only looking around. */
const lookAround = (page: Page) =>
  page.addInitScript(() => sessionStorage.setItem("battuta:later", "1"));

/** The first stop of the path, from its first letter to its last. */
async function play(page: Page, address: string): Promise<void> {
  await page.goto(`${address}/type/stop:en.fj.1`);
  await page.locator(".light .now").waitFor();
  await page.keyboard.type((await page.locator(".light .sheet").textContent()) ?? "");
  await expect(page.getByRole("button", { name: "Press space" })).toBeVisible();
}

/** How many the server has, of whoever is signed in. */
const exercises = (page: Page) =>
  page.evaluate(async () => {
    const { runs }: { runs: object[] } = await (await fetch("/api/export")).json();
    return runs.length;
  });

/** The header says it on every page. */
const signedIn = (page: Page, who: string) =>
  expect(page.getByRole("link", { name: who })).toBeVisible();

test("the owner climbs the first steps, from the line of the log to the first page", async ({
  page,
  installation,
}) => {
  await page.goto(`${installation.address}/shop`);
  await expect(title(page)).toHaveText("Battuta is running");
  const code = page.getByRole("textbox", { name: "The code" });
  await expect(code).toBeFocused();
  await code.fill("x".repeat(43));
  await code.press("Enter");
  await expect(page.getByRole("alert")).toContainText("not the code");
  // As somebody copies it who takes too much.
  await code.fill(`open ${installation.address}/setup, with this token: ${installation.token}`);
  await code.press("Enter");

  await expect(title(page)).toHaveText("What is your name?");
  await expect(name(page)).toBeFocused();
  await page.keyboard.type("Ada");
  await page.keyboard.press("Enter");
  await expect(password(page)).toBeFocused();
  await page.keyboard.type("too short");
  await expect(page.getByText("6 characters to go")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveText("It takes at least 15 characters.");
  // The server knows the common ones.
  await password(page).fill("passwordpassword");
  await page.keyboard.press("Enter");
  await expect(title(page)).toHaveText("Which language shall we speak?");
  await page.getByRole("button", { name: "Press space" }).press("Space");
  await expect(page.getByRole("alert")).toContainText("Many people use it");
  await expect(password(page)).toHaveValue("passwordpassword");
  await password(page).fill(PASSWORD);
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "No, in Italian" }).click();
  await page.getByRole("button", { name: "Press space" }).click();

  await expect(page).toHaveURL(/\/start$/u);
  await expect(page.locator("html")).toHaveAttribute("lang", "it");
  await expect
    .poll(() => page.evaluate(() => fetch("/api/info").then((all) => all.json())))
    .toMatchObject({ setup: false, language: "it", me: { name: "Ada", role: "owner" } });
});

test("the token can arrive with the address, and does not stay there", async ({
  page,
  installation,
}) => {
  await page.goto(`${installation.address}/setup#${installation.token}`);
  await expect(title(page)).toHaveText("What is your name?");
  await expect(page).toHaveURL(`${installation.address}/setup`);
});

test("signing in: wrong, without a network, and right, without losing what is typed", async ({
  page,
  installation,
}) => {
  await installation.own();
  await page.goto(`${installation.address}/shop`);
  await expect(name(page)).toBeFocused();
  await name(page).fill("olga");
  await password(page).fill("wrong");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveText("Wrong name or password.");

  await page.route("**/api/login", (route) => route.abort());
  await password(page).fill(PASSWORD);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("not answering");
  await expect(name(page)).toHaveValue("olga");
  await expect(password(page)).toHaveValue(PASSWORD);

  await page.unroute("**/api/login");
  await page.keyboard.press("Enter");
  await signedIn(page, "Olga");
  await expect(page).toHaveURL(/\/shop$/u);
});

test("after too many tries the page counts the seconds, and then listens again", async ({
  page,
  installation,
}) => {
  await installation.own();
  await lookAround(page);
  await page.goto(`${installation.address}/login`);
  await name(page).fill("Olga");
  await password(page).fill(PASSWORD);
  // The first wait lasts two seconds: a page that opens slowly must not use them up.
  for (let tries = 0; tries < 5; tries++)
    await installation.ask("/login", { name: "Olga", password: "wrong" });
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveText(/^Wait \d seconds?, then try again\.$/u);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await password(page).press("Enter");
  await signedIn(page, "Olga");
});

test("an invite says who sent it, survives a reload, and works once", async ({
  page,
  installation,
}) => {
  await installation.own();
  const link = await installation.invite();
  await page.goto(link);
  await expect(title(page)).toHaveText("Olga invites you to Battuta");
  await expect(page).toHaveURL(`${installation.address}/join`);
  await page.reload();
  await expect(title(page)).toHaveText("Olga invites you to Battuta");
  await name(page).fill("OLGA");
  await page.keyboard.press("Enter");
  await expect(password(page)).toBeFocused();
  await password(page).fill(PASSWORD);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("has that name already");
  await name(page).fill("Ada");
  await page.keyboard.press("Enter");
  await expect(password(page)).toHaveValue(PASSWORD);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/start$/u);
  // The page has to be there: Firefox gives up its parts when it leaves, and the app reloads.
  await expect(password(page)).toHaveCount(0);

  await page.goto(link);
  await expect(title(page)).toHaveText("This link opens nothing");
});

test("what a guest has typed goes to nobody without a question", async ({ page, installation }) => {
  await installation.own();
  await installation.letGuestsIn();
  for (const who of ["Ada", "Bea"]) await installation.person(who);
  const { address } = installation;

  await play(page, address);
  await page.goto(`${address}/login`);
  await signIn(page, "Ada");
  await expect(title(page)).toHaveText("Is it yours?");
  await page.keyboard.press("Space");
  await signedIn(page, "Ada");
  await expect.poll(() => exercises(page)).toBe(1);
  await page.goto(`${address}/settings/account`);
  await page.getByRole("button", { name: "Sign out of this browser" }).click();
  await expect(page.getByRole("link", { name: "Ada" })).toHaveCount(0);

  // The next one at the same computer, who says that it was not them.
  await play(page, address);
  await page.goto(`${address}/login`);
  await signIn(page, "Bea");
  await page.getByRole("button", { name: "It is not mine" }).click();
  await page.getByRole("button", { name: "Erase for ever" }).click();
  // Nobody knows anything about her, so she meets the questions of the first visit.
  await expect(page).toHaveURL(/\/start$/u);
  expect(await exercises(page)).toBe(0);
  await page.goto(`${address}/settings/account`);
  await page.getByRole("button", { name: "Sign out of this browser" }).click();
  await expect(page.getByRole("link", { name: "Bea" })).toHaveCount(0);

  // Nothing has been done since: there is nothing to ask, and nobody else has got anything.
  await page.goto(`${address}/login`);
  await signIn(page, "Ada");
  await signedIn(page, "Ada");
  expect(await exercises(page)).toBe(1);
});

test("another language keeps the code, the name and the step", async ({ page, installation }) => {
  await page.goto(`${installation.address}/setup#${installation.token}`);
  await name(page).fill("Ada");
  await page.keyboard.press("Enter");
  await expect(title(page)).toHaveText("Choose a password");
  await page.getByRole("button", { name: "Italiano" }).click();
  await expect(title(page)).toHaveText("Scegli una password");
  await password(page).fill(PASSWORD);
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Premi spazio" }).click();
  await expect(page).toHaveURL(/\/start$/u);
  await expect
    .poll(() => page.evaluate(() => fetch("/api/info").then((all) => all.json())))
    .toMatchObject({ language: "it", me: { name: "Ada" } });
});

test("a reset link gives a new password and signs in with it", async ({ page, installation }) => {
  await installation.own();
  const link = await installation.reset(await installation.person("Ada"));
  await lookAround(page);
  await page.goto(link);
  await expect(title(page)).toHaveText("Ada, choose a new password");
  await password(page).fill("five quick black cats");
  await page.keyboard.press("Enter");
  await signedIn(page, "Ada");
  // Whoever made the link could have used it first: Ada has to know.
  await page.goto(`${installation.address}/settings/account`);
  await expect(page.getByText("Last link for a new password: today, made by Olga.")).toBeVisible();
  const old = await installation.ask("/login", { name: "Ada", password: PASSWORD });
  expect(old.status).toBe(401);
});

test("a passkey is made in the settings, and opens the door with one press", async ({
  page,
  installation,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "only Chromium has an authenticator for tests");
  await installation.own();
  const devtools = await page.context().newCDPSession(page);
  await devtools.send("WebAuthn.enable", { enableUI: false });
  const { authenticatorId } = await devtools.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });

  await page.goto(`${installation.address}/settings/account`);
  await name(page).fill("Olga");
  await password(page).fill(PASSWORD);
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Add a passkey" }).click();
  await page.getByLabel("What do you call it?").fill("Laptop at home");
  await page.getByLabel("Your password").fill("wrong");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "not the password" })).toBeVisible();
  await page.getByLabel("Your password").fill(PASSWORD);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listitem").filter({ hasText: "Laptop at home" })).toContainText(
    "Created today, never used",
  );

  // Whoever has no finger on the sensor hears it, and can still write the password.
  await devtools.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified: false });
  await page.getByRole("button", { name: "Sign out of this browser" }).click();
  await page.getByRole("button", { name: "Sign in with a passkey" }).click();
  await expect(page.getByText("No passkey was used.")).toBeVisible();
  await devtools.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified: true });
  await page.getByRole("button", { name: "Sign in with a passkey" }).click();
  await signedIn(page, "Olga");

  await page.getByRole("button", { name: "Remove Laptop at home" }).click();
  await page.getByRole("button", { name: "Remove the passkey" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Laptop at home" })).toHaveCount(0);
});

test("the account: the others are signed out, the password changes, and all of it goes away", async ({
  page,
  installation,
}) => {
  await installation.own();
  await installation.person("Ada");
  await installation.ask("/login", { name: "Ada", password: PASSWORD });
  await page.goto(`${installation.address}/settings/account`);
  await name(page).fill("Ada");
  await password(page).fill(PASSWORD);
  await page.keyboard.press("Enter");
  const browsers = page.getByRole("list", { name: "Where you are signed in" });
  await expect(browsers.getByRole("listitem")).toHaveCount(3);
  await page.getByRole("button", { name: "Sign out all the others" }).click();
  await expect(browsers.getByRole("listitem")).toHaveCount(1);

  await page.getByRole("button", { name: "Change your name" }).click();
  await expect(page.getByLabel("The new name")).toBeFocused();
  await page.keyboard.type("Ada Lovelace");
  await page.getByLabel("Your password", { exact: true }).fill(PASSWORD);
  await page.keyboard.press("Enter");
  await expect(page.getByText("From now on you sign in as Ada Lovelace.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Change your name" })).toBeFocused();

  await page.getByRole("button", { name: "Change the password" }).click();
  await expect(page.getByLabel("The one you have now")).toBeFocused();
  await page.keyboard.type(PASSWORD);
  await page.getByLabel("The new one").fill("five quick black cats");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Password changed.")).toBeVisible();

  await page.getByRole("button", { name: "Erase your account" }).click();
  await expect(page.getByLabel("Your password")).toBeFocused();
  await page.keyboard.type(PASSWORD);
  await page.getByRole("button", { name: "Erase it for ever" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "not the password" })).toBeVisible();
  await page.getByLabel("Your password").fill("five quick black cats");
  await page.keyboard.press("Enter");
  await expect(title(page)).toHaveText("Pick up where you left off");
  const again = await installation.ask("/login", {
    name: "Ada Lovelace",
    password: "five quick black cats",
  });
  expect(again.status).toBe(401);
});
