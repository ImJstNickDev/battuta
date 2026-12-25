/** What the browser tests have in common. */
import { type BrowserContext, type Page, expect, test as base } from "@playwright/test";

/** The app during development: it has simulated people, any text to type, and an invented language. */
export const LOOK = process.env["BATTUTA_LOOK_URL"] ?? "";

/** Nobody answers. During development the app has modules below `/src/api/`: they are not a server. */
export const noServer = (where: Page | BrowserContext) =>
  where.route(
    ({ pathname }) => pathname.startsWith("/api/"),
    (route) => route.abort(),
  );

export const GUEST = {
  version: "0.0.0",
  setup: false,
  guests: true,
  boards: true,
  language: "en",
  password: 12,
  hidden: {},
  me: null,
};

export const ADA = { id: 1, name: "Ada", role: "user", passkeys: 0, duels: 0 };

/** What the server says of itself and of who is there: a guest, if nothing else. */
export const says = (page: Page, change: object = {}) =>
  page.route("**/api/info", (route) => route.fulfill({ json: { ...GUEST, ...change } }));

/** Whoever has never typed meets the questions of the first visit, unless they are only looking around. */
export const lookAround = (where: Page | BrowserContext) =>
  where.addInitScript(() => sessionStorage.setItem("battuta:later", "1"));

export const title = (page: Page) => page.getByRole("heading", { level: 1 });
export const field = (page: Page) => page.getByLabel("Type the text here");

/** What a screen reader is given to say when it can, and what it must say at once. */
export const news = (page: Page) => page.locator('[aria-live="polite"]').filter({ hasText: /\S/u });
export const trouble = (page: Page) =>
  page.locator('[aria-live="assertive"]').filter({ hasText: /\S/u });

/** What there is to type, as soon as somebody can. */
export async function textOf(page: Page): Promise<string> {
  await expect(page.getByLabel(/^(?:Type the text here|Scrivi qui il testo)$/u)).toBeFocused();
  return (await page.locator("#text").textContent()) ?? "";
}

/**
 * An answer to a question of the settings, as the browser has written it down: a page that is read
 * again at once does not wait for it. `whose` is the name of what it keeps of somebody.
 */
export const written = (page: Page, key: string, whose = /^battuta-guest$/u) =>
  page.evaluate(
    async ([id, wanted]) => {
      const names = (await indexedDB.databases()).map(({ name = "" }) => name);
      const opening = indexedDB.open(names.find((name) => wanted.test(name)) ?? "");
      await new Promise((resolve) => (opening.onsuccess = resolve));
      const reading = opening.result.transaction("settings").objectStore("settings").get(id);
      await new Promise((resolve) => (reading.onsuccess = resolve));
      opening.result.close();
      return reading.result?.value;
    },
    [key, whose] as const,
  );

/** Nothing on a page may be stopped by the content security policy. */
export const test = base.extend({
  context: async ({ context }, use) => {
    const blocked: string[] = [];
    context.on("console", (message) => {
      if (message.text().startsWith("blocked by policy")) blocked.push(message.text());
    });
    await context.addInitScript(() =>
      document.addEventListener("securitypolicyviolation", (event) =>
        console.error(`blocked by policy: ${event.violatedDirective} ${event.blockedURI}`),
      ),
    );
    await use(context);
    expect(blocked).toEqual([]);
  },
});

/** On the app during development, with no server: who is there comes with the address. */
export const lookTest = test.extend({
  baseURL: LOOK,
  context: async ({ context }, use) => {
    await noServer(context);
    await use(context);
  },
});

export { expect };
