/** What this browser keeps: facts, settings, and what the server has not confirmed yet. */
import { ApiError, getRunKeys, sync } from "../api/client";
import type { SyncRequest } from "../api/generated/SyncRequest";
import { inflated, unpack } from "../engine/log";
import type { Event, Exam, Run, Stroke } from "../model";
import { type Disk, eraseDisk, openDisk } from "./disk";
import { GUEST, Ledger, handOver } from "./ledger";

/** The last answer of the server, to start without it. */
export { rememberedInfo } from "../api/client";

export interface Facts {
  /** False on a new device, until all that the server has is here too. */
  readonly whole: boolean;
  /** In the order of their time, without their key logs. */
  readonly runs: readonly Run[];
  readonly events: readonly Event[];
  readonly exams: readonly Exam[];
  /** Settings changed at least once, as they were written. */
  readonly settings: ReadonlyMap<string, unknown>;
}

/** How things are between this browser, its disk and the server. */
export interface Status {
  /** The server answered the last time that it was asked. Nobody knows before the first time. */
  readonly online: boolean | undefined;
  /** Nobody is signed in any more, or somebody else is: nothing can be sent. */
  readonly signedOut: boolean;
  /** Facts still to be sent. Nothing waits when nobody is signed in. */
  readonly waiting: number;
  /** Runs that the server and this browser both have. It grows with every answer. */
  readonly confirmed: number;
  /** False when the browser refuses to keep anything: the facts go away with the page. */
  readonly lasting: boolean;
}

/** `news` is true when `read` would tell something else than what this tab knows. */
export type Listener = (status: Status, news: boolean) => void;

export interface Store {
  /** Everything at once: the app keeps it in memory. */
  read(): Promise<Facts>;
  addRun(run: Run): Promise<void>;
  addEvent(event: Event): Promise<void>;
  set(key: string, value: unknown): Promise<void>;
  /** The key log of a run, from here or from the server. Empty when it was erased. */
  strokes(run: string): Promise<readonly Stroke[]>;
  /** The body of a text of one's own, unpacked. Nothing when it is gone. */
  text(id: string): Promise<string | undefined>;
  /**
   * Sends what is new and takes what is missing. True when something has arrived.
   * It never fails: `Status` says how it went. The store calls it by itself at the start, after
   * every change, when the network or the page comes back, and again after a failure.
   */
  sync(): Promise<boolean>;
  /** How many facts only this browser has: still to be sent, or refused by the server. */
  unsent(): Promise<number>;
  close(): void;
}

/** Milliseconds: a slider moves many times before it stops. */
const SETTLE = 1500;
/** Milliseconds before trying again: twice as many each time, up to the second number. */
const WAITS = [5_000, 300_000] as const;
/** What browsers let a page send when it goes away is 64 KB, with the headers. */
const FAREWELL = 60_000;

const nameOf = (user: number | "guest") => `battuta-${user}`;

/** Nothing when the browser refuses it with the rest of the storage, as Firefox does. */
function openChannel(name: string): BroadcastChannel | undefined {
  try {
    return new BroadcastChannel(name);
  } catch {
    return undefined;
  }
}

/** One tab at a time. Without locks, two tabs at once waste a request, and break nothing. */
async function alone<Result>(name: string, work: () => Promise<Result>): Promise<Result> {
  let begun = false;
  try {
    return await navigator.locks.request(name, () => {
      begun = true;
      return work();
    });
  } catch (error) {
    // Without HTTPS there are none, and without storage the browser refuses them.
    if (begun) throw error;
    return work();
  }
}

type Fresh = Pick<SyncRequest, "runs" | "events" | "settings">;

class Keeper implements Store {
  readonly #user: number | "guest";
  readonly #disk: Disk;
  readonly #ledger: Ledger;
  readonly #tell: Listener;
  readonly #name: string;
  readonly #channel: BroadcastChannel | undefined;
  readonly #open = new AbortController();
  /** Added by this page and not confirmed yet: a page that goes away has no time to read. */
  readonly #fresh = new Map<string, Partial<Fresh>>();

  #online: boolean | undefined;
  #signedOut = false;
  #failures = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #running: Promise<boolean> = Promise.resolve(false);
  #next: Promise<boolean> | undefined;

  constructor(user: number | "guest", disk: Disk, tell: Listener) {
    this.#user = user;
    this.#disk = disk;
    this.#tell = tell;
    this.#name = nameOf(user);
    this.#ledger = new Ledger(disk, user === "guest" ? GUEST : user, Date.now);
    this.#channel = openChannel(this.#name);
    const { signal } = this.#open;
    this.#channel?.addEventListener("message", ({ data }) => void this.#report(data === true), {
      signal,
    });
    void this.#report(false);
    if (user === "guest") {
      void this.#ledger.tidy();
      return;
    }
    addEventListener("online", () => void this.sync(), { signal });
    // Or a change made before the next request would say that the server is there.
    addEventListener("offline", () => (this.#online = false), { signal });
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.visibilityState === "visible") void this.sync();
        else this.#farewell();
      },
      { signal },
    );
  }

  read(): Promise<Facts> {
    return this.#ledger.read();
  }

  async addRun(run: Run): Promise<void> {
    const { lines, ...rest } = await this.#ledger.addRun(run);
    this.#fresh.set(run.id, { runs: [{ ...rest, lines: [...lines] }] });
    this.#changed(rest.at !== run.at);
  }

  async addEvent(event: Event): Promise<void> {
    const fact = await this.#ledger.addEvent(event);
    this.#fresh.set(event.id, { events: [fact] });
    this.#changed(fact.at !== event.at || fact.kind === "reset" || fact.kind === "drop");
  }

  async set(key: string, value: unknown): Promise<void> {
    this.#fresh.set(key, { settings: [await this.#ledger.set(key, value)] });
    this.#changed(false, SETTLE);
  }

  async strokes(run: string): Promise<readonly Stroke[]> {
    const keys = (await this.#ledger.keysOf(run)) ?? (await this.#remoteKeys(run));
    return keys === undefined ? [] : unpack(keys);
  }

  async text(id: string): Promise<string | undefined> {
    const body = await this.#ledger.keysOf(id);
    return body === undefined ? undefined : inflated(body);
  }

  async #remoteKeys(run: string): Promise<string | undefined> {
    if (this.#user === "guest") return undefined;
    try {
      return (await getRunKeys(run)).keys;
    } catch (error) {
      // A run that only this browser has, and its key log is gone.
      if (error instanceof ApiError && error.code === "not_found") return undefined;
      throw error;
    }
  }

  unsent(): Promise<number> {
    return this.#ledger.unsent();
  }

  sync(): Promise<boolean> {
    if (this.#user === "guest" || this.#open.signal.aborted) return Promise.resolve(false);
    // One at a time, and one more for whatever was added while it was running.
    this.#next ??= this.#after(this.#running);
    return this.#next;
  }

  async #after(before: Promise<boolean>): Promise<boolean> {
    await before;
    this.#next = undefined;
    this.#running = this.#turn();
    return this.#running;
  }

  close(): void {
    clearTimeout(this.#timer);
    this.#open.abort();
    void this.#end();
  }

  async #end(): Promise<void> {
    // A sync that is running still has to write down what it gets.
    await this.#running;
    this.#channel?.close();
    this.#disk.close();
  }

  /** The other tabs show the same facts, and this one sends them. `news`: not what was given. */
  #changed(news: boolean, after = 0): void {
    // Written while the store was closing: the next visit sends it.
    if (this.#open.signal.aborted) return;
    this.#publish(true);
    void this.#report(news);
    this.#later(after);
  }

  #publish(news: boolean): void {
    // A channel has no origin to choose: it never leaves this one.
    // oxlint-disable-next-line unicorn/require-post-message-target-origin
    this.#channel?.postMessage(news);
  }

  #later(wait: number): void {
    clearTimeout(this.#timer);
    if (this.#user === "guest" || this.#open.signal.aborted) return;
    this.#timer = setTimeout(() => void this.sync(), wait);
  }

  async #turn(): Promise<boolean> {
    clearTimeout(this.#timer);
    if (this.#open.signal.aborted) return false;
    const talk = () =>
      this.#ledger.sync((request) => {
        void this.#report(false);
        return sync(request);
      });
    let news = false;
    let wait: number | undefined;
    let failed = false;
    try {
      news = await alone(this.#name, talk);
      this.#online = true;
      this.#signedOut = false;
    } catch (error) {
      failed = true;
      const code = error instanceof ApiError ? error.code : undefined;
      // A server that fails, on a full disk for one, keeps nothing either.
      this.#online = code !== "offline" && code !== "internal";
      this.#signedOut = code === "unauthorized";
      if (error instanceof ApiError && error.wait !== undefined) wait = error.wait * 1000;
      if (code === undefined) console.error(error);
    }

    const waiting = new Set(await this.#ledger.waiting());
    for (const id of this.#fresh.keys()) if (!waiting.has(id)) this.#fresh.delete(id);
    if (failed) {
      const [first, longest] = WAITS;
      wait ??= Math.min(first * 2 ** this.#failures, longest);
      this.#failures += 1;
      // Signing in opens another store: asking again would only get the same answer.
      if (!this.#signedOut) this.#later(wait);
    } else {
      this.#failures = 0;
      this.#publish(news);
    }
    await this.#report(news);
    return news;
  }

  async #report(news: boolean): Promise<void> {
    const waiting = this.#user === "guest" ? 0 : (await this.#ledger.waiting()).length;
    if (this.#open.signal.aborted) return;
    this.#tell(
      {
        online: this.#online,
        signedOut: this.#signedOut,
        waiting,
        confirmed: this.#ledger.belief.count,
        lasting: this.#disk.lasting,
      },
      news,
    );
  }

  /** The last request of a page that goes away. Nobody reads the answer: the next sync gets it. */
  #farewell(): void {
    if (this.#fresh.size === 0 || this.#signedOut) return;
    const request: SyncRequest = {
      user: Number(this.#user),
      ...this.#ledger.belief,
      runs: [],
      events: [],
      settings: [],
    };
    const encoder = new TextEncoder();
    let room = FAREWELL - encoder.encode(JSON.stringify(request)).length;
    for (const fact of this.#fresh.values()) {
      room -= encoder.encode(JSON.stringify(fact)).length;
      if (room < 0) break;
      request.runs.push(...(fact.runs ?? []));
      request.events.push(...(fact.events ?? []));
      request.settings.push(...(fact.settings ?? []));
    }
    sync(request, true).catch(() => undefined);
  }
}

/** Whose data: a person who signed in, or nobody. What a guest did goes to the account they open. */
export async function openStore(
  user: number | "guest",
  tell: Listener = () => undefined,
): Promise<Store> {
  const [disk, guest] = await Promise.all([
    openDisk(nameOf(user)),
    user === "guest" ? undefined : openDisk(nameOf("guest")),
  ]);
  let other: Disk | undefined;
  await handOver(guest ?? disk, user, async (heir) => {
    if (heir === user) return disk;
    other = await openDisk(nameOf(heir));
    return other;
  });
  other?.close();
  guest?.close();
  const store = new Keeper(user, disk, tell);
  void store.sync();
  return store;
}

/** Takes the facts of somebody away from this browser. */
export function forget(user: number | "guest"): Promise<void> {
  return eraseDisk(nameOf(user));
}
