import { type Page, expect, test } from "@playwright/test";

const ADDRESS = "http://localhost/join#a-secret-that-is-shown-once";

/** An owner, and a server that takes everything that these pages send. */
async function open(page: Page, path: string): Promise<object[]> {
  const sent: object[] = [];
  const answers: Readonly<Record<string, object>> = {
    "GET /api/info": {
      version: "0.0.0",
      setup: false,
      guests: false,
      boards: true,
      language: "en",
      password: 12,
      contact: "",
      hidden: {},
      me: { id: 1, name: "Ada", role: "owner", passkeys: 0, duels: 0 },
    },
    "GET /api/admin/invites": [],
    "POST /api/admin/invites": { url: ADDRESS, expires_at: Date.now() + 86_400_000 },
    "GET /api/admin/backups": { rows: [], failed_at: Date.now() },
  };
  await page.route(
    ({ pathname }) => pathname.startsWith("/api/"),
    (route) => {
      const request = route.request();
      const { pathname } = new URL(request.url());
      if (request.method() === "POST" && pathname.startsWith("/api/admin/"))
        sent.push(request.postDataJSON());
      const json = answers[`${request.method()} ${pathname}`];
      return json ? route.fulfill({ json }) : route.fulfill({ status: 204 });
    },
  );
  await page.goto(path);
  return sent;
}

const title = (page: Page) => page.getByRole("heading", { level: 1 });

test("the space bar makes an invite, and its link is gone afterwards", async ({ page }) => {
  const sent = await open(page, "/admin");
  await expect(title(page)).toHaveText("Invite somebody");
  await page.keyboard.press("Space");
  await expect(title(page)).toHaveText("Invite made");
  expect(sent).toContainEqual({ role: "user", note: "", days: 7, uses: 1 });
  await expect(page.getByText(ADDRESS)).toBeVisible();
  await page.getByRole("button", { name: "Back to invites" }).click();
  await expect(title(page)).toBeFocused();
  await expect(page.getByText(ADDRESS)).toHaveCount(0);
});

test("one press hides a sentence, one press brings it back", async ({ page }) => {
  const sent = await open(page, "/admin/sentences");
  await page.getByLabel("Search the sentences").fill("toaster");
  const sentence = page.getByRole("button", { name: /toaster.*(Hide|Show)/iu }).first();
  await sentence.focus();
  await page.keyboard.press("Space");
  await expect(title(page)).toContainText("1 hidden");
  await expect(sentence).toBeFocused();
  await page.keyboard.press("Space");
  await expect(title(page)).not.toContainText("hidden");
  expect(sent).toMatchObject([
    { language: "en", hidden: true },
    { language: "en", hidden: false },
  ]);
});

test("a story of the branches is hidden whole", async ({ page }) => {
  const sent = await open(page, "/admin/sentences");
  await page.getByRole("radio", { name: "Long texts" }).check();
  const story = page.getByRole("button", { name: /^Dear Upstairs.*Kind regards/su });
  await story.focus();
  await page.keyboard.press("Space");
  await expect(title(page)).toContainText("1 hidden");
  await expect(story).toBeFocused();
  expect(sent).toMatchObject([{ language: "en", hidden: true }]);
});

test("a backup that failed is the first thing that the page says", async ({ page }) => {
  await open(page, "/admin/backups");
  await expect(title(page)).toHaveText("The last backup failed");
});
