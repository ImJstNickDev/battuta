/** A server of one's own, with nobody in it yet: what these tests do can be done only once. */
import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Browser, BrowserContextOptions, Page } from "@playwright/test";
import { expect, test as base } from "./app.ts";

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
  readonly #env: Record<string, string>;
  #server: ChildProcess | undefined;
  #owner = "";

  constructor(port: number, folder: string) {
    this.address = `http://localhost:${port}`;
    this.#folder = folder;
    this.#env = {
      BATTUTA_URL: this.address,
      BATTUTA_LISTEN: `127.0.0.1:${port}`,
      BATTUTA_DATA: folder,
    };
  }

  async start(): Promise<void> {
    this.#server = spawn(SERVER, { env: this.#env, stdio: "ignore" });
    await expect
      .poll(() =>
        fetch(`${this.address}/api/health`).then(
          ({ ok }) => ok,
          () => false,
        ),
      )
      .toBe(true);
  }

  async stop(): Promise<void> {
    const server = this.#server;
    const gone = new Promise((resolve) => server?.once("exit", resolve));
    server?.kill();
    await gone;
  }

  backup(): Buffer {
    const more = { env: this.#env, stdio: "pipe", maxBuffer: Infinity } as const;
    return execFileSync(SERVER, ["backup", "-"], more);
  }

  /** As the guide says: the server is stopped, and then it starts again. */
  async restore(copy: Buffer): Promise<void> {
    await this.stop();
    execFileSync(SERVER, ["restore", "-"], { env: this.#env, input: copy, stdio: "pipe" });
    await this.start();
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
export async function enter(
  browser: Browser,
  place: Installation,
  name: string,
  device: BrowserContextOptions = {},
): Promise<Page> {
  const { address } = place;
  const context = await browser.newContext({ baseURL: address, locale: "en-US", ...device });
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
    const installation = new Installation(port, folder);
    await installation.start();
    await use(installation);
    await installation.stop();
    rmSync(folder, { recursive: true });
  },
});

export { expect };
