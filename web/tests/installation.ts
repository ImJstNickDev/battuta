/** A server of one's own, with nobody in it yet: what these tests do can be done only once. */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Browser, expect, type Page, test as base } from "@playwright/test";

/** Playwright builds it before the tests, unless they look at a container. */
const SERVER = join(import.meta.dirname, "../../target/debug/battuta");

export const PASSWORD = "four slow green snails";

const freePort = (): Promise<number> =>
  new Promise((resolve) => {
    const server = createServer().listen(0, "127.0.0.1", () => {
      const at = server.address();
      server.close(() => resolve(typeof at === "object" && at ? at.port : 0));
    });
  });

export class Installation {
  readonly address: string;
  readonly #folder: string;
  #owner = "";

  constructor(address: string, folder: string) {
    this.address = address;
    this.#folder = folder;
  }

  get token(): string {
    return readFileSync(join(this.#folder, "setup-token"), "utf8");
  }

  async ask(path: string, body: object, cookie = "", method = "POST"): Promise<Response> {
    return fetch(`${this.address}/api${path}`, {
      method,
      headers: { "content-type": "application/json", origin: this.address, cookie },
      body: JSON.stringify(body),
    });
  }

  /** Without the first page. */
  async own(): Promise<void> {
    const body = { token: this.token, name: "Olga", password: PASSWORD, language: "en" };
    const answer = await this.ask("/setup", body);
    this.#owner = answer.headers.get("set-cookie")?.split(";")[0] ?? "";
  }

  /** Whether somebody without an account can play. */
  async letGuestsIn(guests = true): Promise<void> {
    const platform = { guests, boards: true, language: "en", password: 15, contact: "" };
    await this.ask("/admin/platform", platform, this.#owner, "PATCH");
  }

  async #link(path: string, body: object): Promise<string> {
    const { url }: { url: string } = await (await this.ask(path, body, this.#owner)).json();
    return url;
  }

  invite(): Promise<string> {
    return this.#link("/admin/invites", { role: "user", note: "", days: 7, uses: 1 });
  }

  /** Somebody who has joined. */
  async person(name: string): Promise<number> {
    const token = (await this.invite()).split("#")[1];
    const answer = await this.ask("/join", { token, name, password: PASSWORD });
    const { id }: { id: number } = await answer.json();
    return id;
  }

  /** `{ suspended: true }`, for example. */
  change(person: number, what: object): Promise<Response> {
    return this.ask(`/admin/users/${person}`, what, this.#owner, "PATCH");
  }

  reset(person: number): Promise<string> {
    return this.#link(`/admin/users/${person}/reset`, {});
  }
}

/** A browser of their own, where somebody has just signed in. */
export async function enter(browser: Browser, place: Installation, name: string): Promise<Page> {
  const { address } = place;
  const context = await browser.newContext({ baseURL: address, locale: "en-US" });
  const answer = await place.ask("/login", { name, password: PASSWORD });
  const [cookie = "", value = ""] = answer.headers.get("set-cookie")?.split(/[=;]/u) ?? [];
  await context.addCookies([{ name: cookie, value, url: address }]);
  return context.newPage();
}

export const test = base.extend<{ installation: Installation }>({
  // oxlint-disable-next-line no-empty-pattern -- Playwright reads the names between the braces
  installation: async ({}, use, info) => {
    info.skip(!existsSync(SERVER), "there is no server to start");
    const [port, folder] = [await freePort(), mkdtempSync(join(tmpdir(), "battuta-"))];
    const address = `http://localhost:${port}`;
    const server = spawn(SERVER, {
      env: { BATTUTA_URL: address, BATTUTA_LISTEN: `127.0.0.1:${port}`, BATTUTA_DATA: folder },
      stdio: "ignore",
    });
    const gone = new Promise((resolve) => server.once("exit", resolve));
    await expect
      .poll(() =>
        fetch(`${address}/api/health`).then(
          ({ ok }) => ok,
          () => false,
        ),
      )
      .toBe(true);
    await use(new Installation(address, folder));
    server.kill();
    await gone;
    rmSync(folder, { recursive: true });
  },
});

export { expect };
