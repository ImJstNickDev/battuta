/** The days of whoever installs it: let somebody in, stop them, close the way they came by, tidy up. */
import type { Page } from "@playwright/test";
import { expect, PASSWORD, test } from "./installation.ts";

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const part = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Administration" }).getByRole("link", { name });

async function signIn(page: Page, address: string, name: string): Promise<void> {
  await page.goto(address);
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.keyboard.press("Enter");
  // Whoever has never played goes on to the first questions.
  await expect(page).toHaveURL(/\/start$/u);
}

test("the owner invites, suspends, closes the invite, and finds it all in the log", async ({
  page,
  browser,
  installation,
}) => {
  await installation.own();
  await signIn(page, installation.address, "Olga");

  // Whoever installs it can let the others in before the first questions.
  await page.getByRole("banner").getByRole("link", { name: "Administration" }).click();
  await expect(title(page)).toHaveText("Invite somebody");
  // At this width the header has no room for it: the account leads there.
  await page.goto(`${installation.address}/settings/account`);
  await page.getByRole("main").getByRole("link", { name: "Administration" }).click();
  await page.getByRole("radio", { name: "Up to 5" }).check();
  await page.getByRole("button", { name: "Press space to make the invite" }).click();
  await expect(title(page)).toHaveText("Invite made");
  const link = (await page.getByText(/\/join#/u).textContent())?.trim() ?? "";

  const theirs = await browser.newContext({ locale: "en-GB" });
  const other = await theirs.newPage();
  await other.goto(link);
  await other.getByRole("textbox", { name: "name" }).fill("Bruno");
  await other.keyboard.press("Enter");
  await other.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await other.keyboard.press("Enter");
  await expect(other).toHaveURL(/\/start$/u);
  await expect(other.getByLabel("Password", { exact: true })).toHaveCount(0);

  await part(page, "People").click();
  await page.getByRole("button", { name: "Manage Bruno" }).click();
  await expect(page.getByText("they have to sign in again")).toBeVisible();
  await page
    .getByRole("radiogroup", { name: "Can sign in" })
    .getByRole("radio", { name: "No" })
    .click();
  await expect(page.getByText("Their invite is still valid")).toBeVisible();
  await other.reload();
  await expect(other.getByRole("textbox", { name: "Name" })).toBeVisible();
  await page.getByRole("button", { name: "Revoke the invite" }).click();
  await expect(page.getByText("Their invite is still valid")).toHaveCount(0);
  await other.goto(link);
  await expect(other.getByRole("textbox", { name: "name" })).toHaveCount(0);
  await theirs.close();

  await part(page, "Backups").click();
  await page.getByRole("button", { name: "Press space to make a backup" }).click();
  await expect(title(page)).toContainText("Last backup");

  await part(page, "Log").click();
  for (const line of ["made a backup", "revoked an invite", "suspended Bruno", "made an invite"])
    await expect(page.getByText(`Olga ${line}`)).toBeVisible();
});

test("at another address than its own, the first page says which one to open", async ({
  page,
  installation,
}) => {
  await installation.own();
  await page.goto(installation.address.replace("localhost", "127.0.0.1"));
  await page.getByRole("textbox", { name: "Name" }).fill("Olga");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.keyboard.press("Enter");
  await expect(page.getByText("not the one in BATTUTA_URL").first()).toBeVisible();
});
