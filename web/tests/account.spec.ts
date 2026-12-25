import type { Page } from "@playwright/test";
import { lookAround, title, trouble } from "./app.ts";
import { expect, type Installation, PASSWORD, test } from "./installation.ts";

const name = (page: Page) => page.getByRole("textbox", { name: "Name" });
const password = (page: Page) => page.getByLabel("Password", { exact: true });
async function signIn(page: Page, who: string, secret = PASSWORD): Promise<void> {
  await name(page).fill(who);
  await password(page).fill(secret);
  await page.keyboard.press("Enter");
}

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
  await expect(title(page)).toHaveText("Create your account");
  await expect(page).toHaveURL(/\/setup$/u);
  const code = page.getByRole("textbox", { name: "Token" });
  await expect(code).toBeFocused();
  await code.fill("x".repeat(43));
  await code.press("Enter");
  await expect(trouble(page)).toContainText("Wrong token");
  // As somebody copies it who takes too much.
  await code.fill(`open ${installation.address}/setup and paste this token: ${installation.token}`);
  await code.press("Enter");

  await expect(title(page)).toHaveText("What’s your name?");
  await expect(name(page)).toBeFocused();
  await page.keyboard.type("Ada");
  await page.keyboard.press("Enter");
  await expect(password(page)).toBeFocused();
  await page.keyboard.type("too short");
  await expect(page.getByText("6 characters to go")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(trouble(page)).toHaveText("Use at least 15 characters.");
  // The server knows the common ones.
  await password(page).fill("passwordpassword");
  await page.keyboard.press("Enter");
  await expect(title(page)).toHaveText("Which language do you want Battuta in?");
  await page.getByRole("button", { name: "Press space" }).press("Space");
  await expect(trouble(page)).toContainText("It’s too common");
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
  await expect(trouble(page)).toHaveText("Wrong name or password.");

  await page.route("**/api/login", (route) => route.abort());
  await password(page).fill(PASSWORD);
  await page.keyboard.press("Enter");
  await expect(trouble(page)).toContainText("isn’t answering");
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
  await expect(trouble(page)).toHaveText(/^Wait \d seconds?, then try again\.$/u);
  await expect(trouble(page)).toHaveCount(0);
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
  await expect(title(page)).toHaveText("Olga has invited you to Battuta");
  await expect(page).toHaveURL(`${installation.address}/join`);
  await page.reload();
  await expect(title(page)).toHaveText("Olga has invited you to Battuta");
  await name(page).fill("OLGA");
  await page.keyboard.press("Enter");
  await expect(password(page)).toBeFocused();
  await password(page).fill(PASSWORD);
  await page.keyboard.press("Enter");
  await expect(trouble(page)).toContainText("is taken");
  await name(page).fill("Ada");
  await page.keyboard.press("Enter");
  await expect(password(page)).toHaveValue(PASSWORD);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/start$/u);
  // The page has to be there: Firefox gives up its parts when it leaves, and the app reloads.
  await expect(password(page)).toHaveCount(0);

  await page.goto(link);
  await expect(title(page)).toHaveText("This link doesn’t work");

  // Ada tries another link, and changes her mind.
  await page.goto(await installation.invite());
  await expect(page.getByText("Ada")).toBeVisible();
  await page.getByRole("link", { name: "Back to the path" }).click();
  await expect(page).toHaveURL(/\/start$/u);
});

test("what a guest has typed goes to nobody without a question", async ({ page, installation }) => {
  test.slow();
  await installation.own();
  await installation.letGuestsIn();
  for (const who of ["Ada", "Bea"]) await installation.person(who);
  const { address } = installation;

  await play(page, address);
  await page.goto(`${address}/login`);
  await signIn(page, "Ada");
  await expect(title(page)).toHaveText("Is this exercise yours?");
  await page.keyboard.press("Space");
  await signedIn(page, "Ada");
  await expect.poll(() => exercises(page)).toBe(1);
  await page.goto(`${address}/settings/account`);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("link", { name: "Ada" })).toHaveCount(0);

  // The next one at the same computer, who says that it was not them.
  await play(page, address);
  await page.goto(`${address}/login`);
  await signIn(page, "Bea");
  await page.getByRole("button", { name: "No, delete it" }).click();
  await page.getByRole("button", { name: "Delete for good" }).click();
  // Nobody knows anything about her, so she meets the questions of the first visit.
  await expect(page).toHaveURL(/\/start$/u);
  expect(await exercises(page)).toBe(0);
  await page.goto(`${address}/settings/account`);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("link", { name: "Bea" })).toHaveCount(0);

  // Nothing has been done since: there is nothing to ask, and nobody else has got anything.
  await page.goto(`${address}/login`);
  await signIn(page, "Ada");
  await signedIn(page, "Ada");
  expect(await exercises(page)).toBe(1);
});

/** Opens an invite and takes a name. */
async function join(page: Page, installation: Installation, who: string): Promise<void> {
  await page.goto(await installation.invite());
  await name(page).fill(who);
  await page.keyboard.press("Enter");
  await password(page).fill(PASSWORD);
  await page.keyboard.press("Enter");
}

/** The page asks the server who is there, as it does when the network is back. */
async function askAgain(page: Page): Promise<void> {
  const heard = page.waitForResponse("**/api/info");
  await page.context().setOffline(true);
  await page.context().setOffline(false);
  await (await heard).finished();
}

/** Types a stop, and `change` happens on the server after its first letters. */
async function playWhile(page: Page, address: string, change: () => Promise<void>): Promise<void> {
  await page.goto(`${address}/type/stop:en.fj.1`);
  await page.locator(".light .now").waitFor();
  const text = (await page.locator(".light .sheet").textContent()) ?? "";
  await page.keyboard.type(text.slice(0, 10));
  await change();
  await askAgain(page);
  await page.keyboard.type(text.slice(10));
  await expect(page.getByRole("button", { name: "Press space" })).toBeVisible();
}

test("guests are switched off while one of them types: nothing is lost", async ({
  page,
  installation,
}) => {
  await installation.own();
  await installation.letGuestsIn();
  const { address } = installation;
  await playWhile(page, address, () => installation.letGuestsIn(false));

  await page.goto(`${address}/shop`);
  await expect(title(page)).toHaveText("You now need an account");
  await expect(page.getByText("still in this browser")).toBeVisible();
  // Theirs to take or to erase, also from outside.
  await page.getByRole("link", { name: "Your data" }).click();
  await expect(page.getByRole("button", { name: "Delete everything" })).toBeVisible();
  await page.getByRole("link", { name: "Sign in" }).click();
  await expect(title(page)).toHaveText("You now need an account");

  await join(page, installation, "Ada");
  await expect(title(page)).toHaveText("Is this exercise yours?");
  await page.keyboard.press("Space");
  await signedIn(page, "Ada");
  await expect.poll(() => exercises(page)).toBe(1);
});

test("guests are switched off while a lesson is on its way", async ({ page, installation }) => {
  await installation.own();
  await installation.letGuestsIn();
  await lookAround(page);
  await page.goto(installation.address);
  await expect(page.getByRole("button", { name: "Press space" })).toBeVisible();
  await installation.letGuestsIn(false);
  // The lesson arrives when the question is there already, and does not take its place.
  await page.route("**/assets/Lesson*", async (route) => {
    await name(page).waitFor();
    await route.continue();
  });
  const lesson = page.waitForResponse("**/assets/Lesson*.js");
  await page.goto(`${installation.address}/type/stop:en.fj.1`, { waitUntil: "commit" });
  await (await lesson).finished();
  await expect(page.locator("#text")).toHaveCount(0);
  await expect(name(page)).toBeVisible();
});

test("signed out from elsewhere while typing: the exercise stays with its owner", async ({
  page,
  installation,
}) => {
  await installation.own();
  await installation.letGuestsIn();
  await installation.person("Ada");
  const { address } = installation;
  // On a new computer the first question is not the only thing to do.
  await page.goto(address);
  await page.getByRole("link", { name: "Sign in to your account" }).click();
  await signIn(page, "Ada");
  await expect(title(page)).toHaveText("Which language do you want to type in?");

  await playWhile(page, address, () => page.context().clearCookies());
  await page.getByRole("button", { name: "Press space" }).press("Space");
  await page.getByRole("button", { name: "Press space" }).press("Space");
  await expect(title(page)).toHaveText("Sign in again");
  await expect(page.getByText("What you typed is saved in this browser.")).toBeVisible();
  await signIn(page, "Ada");
  // Nobody asks whose it is, and the next stop is there.
  await expect(page).toHaveURL(/\/type\/stop:en\.fj\.2$/u);
  await expect(page.locator(".light .now")).toBeVisible();
  await expect.poll(() => exercises(page)).toBe(1);
});

test("signed in again elsewhere while typing: the text goes on, for its owner only", async ({
  page,
  installation,
}) => {
  await installation.own();
  for (const who of ["Ada", "Bea"]) await installation.person(who);
  const { address } = installation;
  const context = page.context();
  const change = async (who: string) => {
    await context.clearCookies();
    await askAgain(page);
    const data = { name: who, password: PASSWORD };
    await context.request.post(`${address}/api/login`, { data });
  };
  await lookAround(page);
  await page.goto(`${address}/login`);
  await signIn(page, "Ada");
  await signedIn(page, "Ada");
  await playWhile(page, address, () => change("Ada"));
  await expect.poll(() => exercises(page)).toBe(1);

  await page.goto(`${address}/type/stop:en.fj.1`);
  const first = page.locator(".light span").first();
  await expect(first).toHaveClass(/\bnow\b/u);
  await page.keyboard.type((await page.locator(".light .sheet").textContent())?.slice(0, 10) ?? "");
  await expect(first).not.toHaveClass(/\bnow\b/u);
  await change("Bea");
  await askAgain(page);
  await expect(first).toHaveClass(/\bnow\b/u);
});

test("a challenge opened after the session has ended asks to sign in", async ({
  page,
  installation,
}) => {
  await installation.own();
  const { address } = installation;
  await lookAround(page);
  await page.goto(`${address}/login`);
  await signIn(page, "Olga");
  await signedIn(page, "Olga");
  await page.context().clearCookies();
  // The server says who is there when the page is here already, and has been refused.
  const refused = Promise.withResolvers<void>();
  await page.route("**/api/info", async (route) => {
    await refused.promise;
    await route.continue();
  });
  await page.goto(`${address}/duel/bcdfg`);
  await expect(title(page)).toHaveText("This challenge doesn’t exist");
  refused.resolve();
  await expect(title(page)).toHaveText("Sign in again");
});

test("the first questions are for each person, once", async ({ page, installation }) => {
  await installation.own();
  await installation.letGuestsIn();
  const { address } = installation;
  await page.goto(address);
  await expect(title(page)).toHaveText("Which language do you want to type in?");
  await page.getByRole("button", { name: "No, Italian" }).click();
  await expect(title(page)).toHaveText(/Press the key|Do your keys/u);

  // The invite comes halfway: the answers come along.
  await join(page, installation, "Ada");
  await expect(title(page)).toHaveText(/Press the key|Do your keys/u);
  await page.goto(`${address}/settings/account`);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("link", { name: "Ada" })).toHaveCount(0);
  await page.goto(address);
  await expect(title(page)).toHaveText("Which language do you want to type in?");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("English");
});

test("the token can arrive with the address, and another language keeps it", async ({
  page,
  installation,
}) => {
  await page.goto(`${installation.address}/setup#${installation.token}`);
  await expect(page).toHaveURL(`${installation.address}/setup`);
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
  await expect(
    page.getByText("Last link to change the password: today, created by Olga."),
  ).toBeVisible();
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
  await page.getByLabel("Name of the passkey").fill("Laptop at home");
  await page.getByLabel("Your password").fill("wrong");
  await page.keyboard.press("Enter");
  await expect(trouble(page).filter({ hasText: "Wrong password" })).toBeVisible();
  await page.getByLabel("Your password").fill(PASSWORD);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listitem").filter({ hasText: "Laptop at home" })).toContainText(
    "Created today, never used",
  );

  // Whoever has no finger on the sensor hears it, and can still write the password.
  await devtools.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified: false });
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("button", { name: "Sign in with a passkey" }).click();
  await expect(trouble(page)).toContainText("No passkey was used.");
  await devtools.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified: true });
  // The page has asked again meanwhile, and this device needs no finger: it can answer before the press.
  await page
    .getByRole("button", { name: "Sign in with a passkey" })
    .click({ timeout: 5000 })
    .catch(() => {});
  await signedIn(page, "Olga");

  await page.getByRole("button", { name: "Change password" }).click();
  await page.keyboard.type(PASSWORD);
  await page.getByLabel("New password").fill("five quick black cats");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Remove any passkey")).toBeVisible();

  await page.getByRole("button", { name: "Remove Laptop at home" }).click();
  await page.getByRole("button", { name: "Remove the passkey" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Laptop at home" })).toHaveCount(0);

  // The device still has it, and answers by itself: the page must not ask it for ever.
  let answers = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && request.postData()?.includes("credential")) answers += 1;
  });
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(trouble(page)).toContainText("This passkey isn’t valid.");
  await signIn(page, "Olga", "five quick black cats");
  await signedIn(page, "Olga");
  expect(answers).toBeLessThan(3);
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

  await page.getByRole("button", { name: "Change name" }).click();
  await expect(page.getByLabel("New name")).toBeFocused();
  await page.keyboard.type("Ada Lovelace");
  await page.getByLabel("Your password", { exact: true }).fill(PASSWORD);
  await page.keyboard.press("Enter");
  await expect(page.getByText("You now sign in as Ada Lovelace.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Change name" })).toBeFocused();

  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByLabel("Current password")).toBeFocused();
  await page.keyboard.type(PASSWORD);
  await page.getByLabel("New password").fill("five quick black cats");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Password changed.")).toBeVisible();

  await page.getByRole("button", { name: "Delete your account" }).click();
  await expect(page.getByLabel("Your password")).toBeFocused();
  await page.keyboard.type(PASSWORD);
  await page.getByRole("button", { name: "Delete for good" }).click();
  await expect(trouble(page).filter({ hasText: "Wrong password" })).toBeVisible();
  await page.getByLabel("Your password").fill("five quick black cats");
  await page.keyboard.press("Enter");
  await expect(title(page)).toHaveText("Sign in to Battuta");
  const again = await installation.ask("/login", {
    name: "Ada Lovelace",
    password: "five quick black cats",
  });
  expect(again.status).toBe(401);
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("a finger signs in, and no key is named", async ({ page, installation }) => {
    await installation.own();
    await lookAround(page);
    await page.goto(`${installation.address}/login`);
    await name(page).fill("Olga");
    await password(page).fill(PASSWORD);
    await page.getByRole("button", { name: "Tap to sign in" }).tap();
    await signedIn(page, "Olga");
  });

  test("the field of every question is in the window", async ({ page, installation }) => {
    await page.goto(`${installation.address}/setup`);
    // Only when the ball has landed there: the steps slide until then.
    const there = page.locator("[aria-current=step]");
    await page.getByRole("textbox", { name: "Token" }).fill(installation.token);
    await page.keyboard.press("Enter");
    await expect(there.getByRole("textbox", { name: "Name" })).toBeInViewport({ ratio: 0.99 });
    await page.keyboard.type("Ada");
    await page.keyboard.press("Enter");
    await expect(there.getByLabel("Password", { exact: true })).toBeInViewport({ ratio: 0.99 });
  });
});
