/**
 * The facts of one person in this browser, and the protocol that keeps their devices in step.
 *
 * It knows a disk, a clock and somebody who carries a request to the server: nothing else of the
 * browser, so that the tests can break all three. docs/architecture.md has the rules, "Sync".
 */
import { ApiError } from "../api/client";
import type { EventRecord } from "../api/generated/EventRecord";
import type { SettingRecord } from "../api/generated/SettingRecord";
import type { SyncReply } from "../api/generated/SyncReply";
import type { SyncRequest } from "../api/generated/SyncRequest";
import { dayOf } from "../game/calendar";
import type { Event, Run } from "../model";
import { digestOf } from "./digest";
import type { Disk, Page } from "./disk";
import type { Facts } from "./store";

export type Post = (request: SyncRequest) => Promise<SyncReply>;

/** What one request carries at most. The characters are those of the JSON. */
const FACTS = 200;
const CHARACTERS = 500_000;
/** After failures it carries fewer, down to these: a slow network never gets a long one through. */
const FEW = 25;
/** Runs in one pack. */
const PACK = 250;
/** Instead of the number of a person. */
export const GUEST = 0;
/** Requests refused as a whole after which a conversation is given up. */
const REFUSALS = 40;

/** Everything older than these times is gone: all of it, or only the key logs. */
interface Limits {
  readonly all: number;
  readonly keys: number;
}

function limitsOf(events: Iterable<Event>): Limits {
  let all = 0;
  let keys = 0;
  for (const { kind, data } of events) {
    if (kind === "reset") all = Math.max(all, data.before);
    if (kind === "erase") keys = Math.max(keys, data.before);
  }
  return { all, keys: Math.max(all, keys) };
}

const erases = ({ kind }: Event): boolean => kind === "erase" || kind === "reset";

/** What erases, a text too, is never erased: it has to go on applying to what arrives later. */
const isGone = (event: Event, { all }: Limits): boolean =>
  event.at < all && !erases(event) && event.kind !== "drop";

const inTime = (one: { readonly at: number }, other: { readonly at: number }): number =>
  one.at - other.at;

const same = (one: unknown, other: unknown): boolean =>
  JSON.stringify(one) === JSON.stringify(other);

function dropFact(page: Page, table: "runs" | "events" | "exams", id: string): void {
  page.drop(table, id);
  page.drop("keys", id);
  page.drop("outbox", id);
  page.drop("refused", id);
}

/** An event as it stays among the others, and the body of a text: that has a place of its own. */
function split(event: Event): { bare: Event; body?: string | undefined } {
  if (event.kind !== "text") return { bare: event };
  const { body, ...data } = event.data;
  return { bare: { ...event, data }, body };
}

function putEvent(page: Page, event: Event): void {
  const { bare, body } = split(event);
  page.put("events", event.id, bare);
  if (body !== undefined) page.put("keys", event.id, body);
}

const droppedIn = (events: Iterable<Event>): ReadonlySet<string> =>
  new Set([...events].flatMap(({ kind, data }) => (kind === "drop" ? [data.id] : [])));

/** It brought one of these texts, or gave it a name. */
const isAbout = ({ kind, data }: Event, texts: ReadonlySet<string>): boolean =>
  kind === "text" && texts.has(data.id);

/** Typed on one of these texts: its lines and its keys are the words of that text. */
const isOn = ({ place }: Run, texts: ReadonlySet<string>): boolean =>
  place.startsWith("text:") && texts.has(place.slice(5).split(".")[0] ?? "");

/** The runs stay when their text goes, without a word of it. */
async function emptyRuns(page: Page, texts: ReadonlySet<string>): Promise<void> {
  await openPacks(page);
  for (const run of await page.all("runs")) {
    if (!isOn(run, texts)) continue;
    page.put("runs", run.id, { ...run, lines: [] });
    page.drop("keys", run.id);
  }
}

/** What the pages give may be a proxy of Svelte, which no database takes, or change later. */
function plain<Value>(value: Value): Value {
  const other: Value = JSON.parse(JSON.stringify(value));
  return other;
}

const unpackRuns = (pack: string): Run[] => JSON.parse(pack);

export async function allRuns(page: Page): Promise<Run[]> {
  const [packs, runs] = await Promise.all([page.all("packs"), page.all("runs")]);
  return [...packs.flatMap(unpackRuns), ...runs];
}

/** Every run in a row of its own again, for what has to look at them one by one. */
async function openPacks(page: Page): Promise<void> {
  for (const id of await page.ids("packs")) {
    for (const run of unpackRuns((await page.get("packs", id)) ?? "[]")) {
      page.put("runs", run.id, run);
    }
    page.drop("packs", id);
  }
}

/** Notes that the server has these runs, or that nobody has them any more. */
async function tally(page: Page, ids: readonly string[], sign: 1 | -1): Promise<void> {
  const [count = 0, digest = 0] = await Promise.all([
    page.get("meta", "count"),
    page.get("meta", "digest"),
  ]);
  page.put("meta", "count", count + sign * ids.length);
  page.put("meta", "digest", (digest + sign * digestOf(ids)) >>> 0);
}

/** Takes away what is beyond the limits. True when a fact has gone, key logs aside. */
async function sweep(page: Page, limits: Limits): Promise<boolean> {
  await openPacks(page);
  const [runs, events, exams, outbox, refused] = await Promise.all([
    page.all("runs"),
    page.all("events"),
    page.all("exams"),
    page.ids("outbox"),
    page.ids("refused"),
  ]);
  const old = {
    runs: runs.filter(({ at }) => at < limits.all),
    events: events.filter((event) => isGone(event, limits)),
    exams: exams.filter(({ at }) => at < limits.all),
  };
  const unconfirmed = new Set([...outbox, ...refused]);
  const ids = old.runs.map(({ id }) => id).filter((id) => !unconfirmed.has(id));
  await tally(page, ids, -1);
  for (const { id, at } of runs) if (at < limits.keys) page.drop("keys", id);
  for (const { id } of old.runs) dropFact(page, "runs", id);
  for (const { id } of old.events) dropFact(page, "events", id);
  for (const { id } of old.exams) dropFact(page, "exams", id);
  return old.runs.length + old.events.length + old.exams.length > 0;
}

/** How far this browser has got, how far the server was when it said so, and the runs it confirmed. */
type Belief = Required<Pick<SyncRequest, "cursor" | "latest" | "count" | "digest">>;

/** What has been sent in one conversation, and which version of it: the time of a setting. */
type Sent = Map<string, number>;

interface Question {
  readonly request: SyncRequest;
  readonly carried: Sent;
  /** There is more to send. */
  readonly more: boolean;
}

const NOTHING = { runs: [], events: [], settings: [], exams: [], more: false, again: false };

/** Refused for what it carries, not for who sends it. */
const isRefusal = (error: unknown): boolean =>
  error instanceof ApiError && (error.code === "bad_request" || error.code === "too_large");

export class Ledger {
  readonly #disk: Disk;
  readonly #user: number;
  readonly #now: () => number;
  readonly #pack: number;
  /** Facts in one request, until a conversation goes well from beginning to end. */
  #most = FACTS;
  /** The first conversation of this visit has not ended yet. */
  #first = true;
  /** What the last request said that this browser has. Old, perhaps, but never wrong. */
  belief: Belief = { cursor: 0, latest: 0, count: 0, digest: 0 };

  constructor(disk: Disk, user: number, now: () => number, pack = PACK) {
    this.#disk = disk;
    this.#user = user;
    this.#now = now;
    this.#pack = pack;
  }

  read(): Promise<Facts> {
    return this.#disk.look(async (page) => {
      const [runs, events, exams, settings, whole] = await Promise.all([
        allRuns(page),
        page.all("events"),
        page.all("exams"),
        page.all("settings"),
        page.get("meta", "whole"),
      ]);
      return {
        whole: this.#user === GUEST || whole === 1,
        runs: runs.toSorted(inTime),
        events: events.toSorted(inTime),
        exams: exams.toSorted(inTime),
        settings: new Map(settings.map(({ key, value }) => [key, value])),
      };
    });
  }

  /** The key log of a run, or the body of a text. */
  keysOf(id: string): Promise<string | undefined> {
    return this.#disk.look((page) => page.get("keys", id));
  }

  /** Ids and names of what the server has not given back yet. */
  waiting(): Promise<string[]> {
    return this.#disk.look((page) => page.ids("outbox"));
  }

  /** With what it has refused: that may come from a clock that ran ahead, and be taken later. */
  unsent(): Promise<number> {
    return this.#disk.look(async (page) => {
      const ids = await Promise.all([page.ids("outbox"), page.ids("refused")]);
      return new Set(ids.flat()).size;
    });
  }

  addRun(run: Run): Promise<Run> {
    return this.#disk.change(async (page) => {
      // Sent twice, it would wait for ever: the server gives back only what is new to it.
      const known = await page.get("runs", run.id);
      if (known) return known;
      const events = await page.all("events");
      const limits = limitsOf(events);
      const { keys, ...rest } = afterReset(plain(run), limits);
      page.put("runs", run.id, rest);
      if (keys !== undefined && rest.at >= limits.keys) page.put("keys", run.id, keys);
      page.put("outbox", run.id, 1);
      const dropped = droppedIn(events);
      if (isOn(run, dropped)) await emptyRuns(page, dropped);
      return { ...rest, ...(keys === undefined ? {} : { keys }) };
    });
  }

  addEvent(event: Event): Promise<Event> {
    return this.#disk.change(async (page) => {
      const known = await page.all("events");
      const twin = known.find(({ id }) => id === event.id);
      if (twin) return twin;
      let fact = afterReset(plain(event), limitsOf(known));
      if (fact.kind === "text" || fact.kind === "drop") {
        const text = new Set([fact.data.id]);
        const others = known.filter((one) => isAbout(one, text));
        if (fact.kind === "drop") {
          for (const { id } of others) dropFact(page, "events", id);
          await emptyRuns(page, text);
        }
        // Whoever changes a text has seen it, whatever the clock says.
        const latest = Math.max(fact.at, ...others.map(({ at }) => at + 1));
        if (latest > fact.at) fact = { ...fact, at: latest, day: dayOf(latest) };
      }
      putEvent(page, fact);
      page.put("outbox", fact.id, 1);
      if (erases(fact)) await sweep(page, limitsOf([...known, fact]));
      return fact;
    });
  }

  set(key: string, value: unknown): Promise<SettingRecord> {
    return this.#disk.change(async (page) => {
      const before = await page.get("settings", key);
      // Whoever changes a setting has seen the value that was there, whatever the clock says.
      const record = { key, value: plain(value), at: Math.max(this.#now(), (before?.at ?? 0) + 1) };
      page.put("settings", key, record);
      page.put("outbox", key, 1);
      page.drop("refused", key);
      return record;
    });
  }

  /**
   * One conversation with the server, until neither has anything left to say.
   * True when it changed what this browser knows. Fails when the server cannot be asked.
   */
  async sync(post: Post): Promise<boolean> {
    const sent: Sent = new Map();
    let news = false;
    let restarted = false;
    let refusals = 0;
    let facts = this.#most;
    for (;;) {
      const { request, carried, more } = await this.#ask(sent, facts);
      let reply: SyncReply;
      try {
        reply = await post(request);
      } catch (error) {
        if (!isRefusal(error) || carried.size === 0 || ++refusals > REFUSALS) {
          this.#most = Math.max(FEW, Math.ceil(carried.size / 2));
          throw error;
        }
        // One broken fact must not keep all the others here: look for it, and leave it out.
        if (carried.size > 1) {
          facts = Math.ceil(carried.size / 2);
          continue;
        }
        const { cursor, latest = cursor } = request;
        reply = { ...NOTHING, cursor, latest, refused: [...carried.keys()] };
      }
      facts = Math.min(this.#most, facts * 2);
      for (const [id, at] of carried) sent.set(id, at);
      const learnt = await this.#learn(request.cursor, reply, sent);
      // Another tab was quicker: its answer is on the disk, and this one is worth nothing.
      if (!learnt) continue;
      news ||= learnt.news;
      if (learnt.again) {
        if (restarted) throw new Error("the server and this browser do not agree on the runs");
        restarted = true;
        sent.clear();
      } else if (!more && (!reply.more || reply.cursor === request.cursor)) {
        break;
      }
    }
    this.#first = false;
    this.#most = FACTS;
    await this.tidy();
    return news;
  }

  /**
   * Packs the runs that nobody has to look at one by one any more, once there are enough of them:
   * the confirmed ones, and all those of a guest.
   */
  async tidy(): Promise<void> {
    if ((await this.#disk.look((page) => page.ids("runs"))).length < this.#pack) return;
    await this.#disk.change(async (page) => {
      const [runs, outbox, refused] = await Promise.all([
        page.all("runs"),
        page.ids("outbox"),
        page.ids("refused"),
      ]);
      const unconfirmed = new Set(this.#user === GUEST ? [] : [...outbox, ...refused]);
      const ready = runs.filter(({ id }) => !unconfirmed.has(id));
      for (let from = 0; from + this.#pack <= ready.length; from += this.#pack) {
        const pack = ready.slice(from, from + this.#pack);
        for (const { id } of pack) page.drop("runs", id);
        page.put("packs", pack[0]?.id ?? "", JSON.stringify(pack));
      }
    });
  }

  #ask(sent: Sent, facts: number): Promise<Question> {
    return this.#disk.look(async (page) => {
      const [
        events,
        settings,
        outbox,
        refused,
        cursor = 0,
        count = 0,
        digest = 0,
        latest = cursor,
      ] = await Promise.all([
        page.all("events"),
        page.all("settings"),
        page.ids("outbox"),
        page.ids("refused"),
        page.get("meta", "cursor"),
        page.get("meta", "count"),
        page.get("meta", "digest"),
        page.get("meta", "latest"),
      ]);
      const waiting = new Set(outbox);
      const apart = new Set(refused);
      this.belief = { cursor, latest, count, digest };

      const request: SyncRequest = {
        user: this.#user,
        ...this.belief,
        runs: [],
        events: [],
        settings: [],
      };
      const carried: Sent = new Map();
      let characters = 0;
      /** Takes a fact along if there is room. The first one always fits. */
      const take = <Row>(rows: Row[], row: Row, id: string, at: number): boolean => {
        characters += JSON.stringify(row).length;
        if (carried.size > 0 && (characters > CHARACTERS || carried.size >= facts)) return false;
        rows.push(row);
        carried.set(id, at);
        return true;
      };

      // What was refused may come from a clock that ran ahead: every visit tries once more.
      const isDue = (id: string, at = 0) =>
        (waiting.has(id) || (this.#first && apart.has(id))) && sent.get(id) !== at;
      // An erasure goes first: until the server knows it, it would count runs that are gone here.
      for (const event of [...events.filter(erases), ...events.filter((one) => !erases(one))]) {
        if (!isDue(event.id)) continue;
        let whole: EventRecord = event;
        if (event.kind === "text") {
          const body = await page.get("keys", event.id);
          if (body !== undefined) whole = { ...event, data: { ...event.data, body } };
        }
        if (!take(request.events, whole, event.id, 0)) return { request, carried, more: true };
      }
      for (const setting of settings) {
        const { key, at } = setting;
        if (isDue(key, at) && !take(request.settings, setting, key, at)) {
          return { request, carried, more: true };
        }
      }
      for (const id of [...waiting, ...apart]) {
        if (!isDue(id)) continue;
        const [run, keys] = await Promise.all([page.get("runs", id), page.get("keys", id)]);
        // Events and settings wait in the same place.
        if (!run) continue;
        const record = { ...run, lines: [...run.lines], ...(keys === undefined ? {} : { keys }) };
        if (!take(request.runs, record, id, 0)) return { request, carried, more: true };
      }
      return { request, carried, more: false };
    });
  }

  /** Writes an answer, and where it ends, at one moment: a crash loses both or neither. */
  #learn(
    asked: number,
    reply: SyncReply,
    sent: Sent,
  ): Promise<{ news: boolean; again: boolean } | undefined> {
    return this.#disk.change(async (page) => {
      const [cursor = 0, whole, outbox, known, settings] = await Promise.all([
        page.get("meta", "cursor"),
        page.get("meta", "whole"),
        page.ids("outbox"),
        page.all("events"),
        page.all("settings"),
      ]);
      if (cursor !== asked) return undefined;
      const waiting = new Set(outbox);
      const events = new Map(known.map((event) => [event.id, event]));
      const mine = new Map(settings.map((setting) => [setting.key, setting]));
      /** It has changed since it was sent, and the server has not seen the change. */
      const isUnseen = (key: string) => {
        const setting = mine.get(key);
        return setting !== undefined && waiting.has(key) && sent.get(key) !== setting.at;
      };
      let news = false;

      for (const id of reply.refused) {
        // A reset may have taken it away in the meantime.
        if (!waiting.has(id) || isUnseen(id)) continue;
        page.drop("outbox", id);
        page.put("refused", id, 1);
      }
      // An erasure that the server refuses cannot apply here alone: ask for what it took away.
      const undone = reply.refused.filter((id) => {
        const event = events.get(id);
        return event !== undefined && erases(event);
      });
      for (const id of undone) {
        events.delete(id);
        dropFact(page, "events", id);
      }

      // The server gives back what a browser wrote: `wire.rs` has fewer types than `model.ts`.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      const told = reply.events as Event[];
      for (const event of told) events.set(event.id, event);
      const limits = limitsOf(events.values());
      const dropped = droppedIn(events.values());
      for (const event of told) {
        news ||= !waiting.has(event.id);
        page.drop("outbox", event.id);
        page.drop("refused", event.id);
        if (!isGone(event, limits) && !isAbout(event, dropped)) putEvent(page, event);
      }
      for (const event of known) if (isAbout(event, dropped)) dropFact(page, "events", event.id);

      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      for (const run of reply.runs as Run[]) {
        news ||= !waiting.has(run.id);
        page.drop("outbox", run.id);
        page.drop("refused", run.id);
        if (run.at < limits.all) continue;
        page.put("runs", run.id, run);
      }
      if (told.some(({ kind }) => kind === "drop")) await emptyRuns(page, dropped);

      const confirmed = reply.runs.filter((run) => run.at >= limits.all);
      await tally(
        page,
        confirmed.map(({ id }) => id),
        1,
      );

      for (const exam of reply.exams) {
        news = true;
        if (exam.at >= limits.all) page.put("exams", exam.id, exam);
      }

      for (const setting of reply.settings) {
        const before = mine.get(setting.key);
        // The times decide only between changes that the server has not compared by itself.
        if (before && isUnseen(setting.key) && before.at > setting.at) continue;
        news ||= !same(before?.value, setting.value);
        page.put("settings", setting.key, setting);
        page.drop("outbox", setting.key);
        page.drop("refused", setting.key);
        mine.set(setting.key, setting);
      }

      if (told.some(erases) && (await sweep(page, limits))) news = true;

      const again = reply.again || undone.length > 0;
      if (again) await restart(page);
      page.put("meta", "cursor", again ? 0 : reply.cursor);
      page.put("meta", "latest", again ? 0 : reply.latest);
      if (!again && !reply.more && !whole) {
        page.put("meta", "whole", 1);
        news = true;
      }
      return { news, again };
    });
  }
}

/** A clock that is behind must not date a new fact before the last reset, which would take it. */
function afterReset<Fact extends Run | Event>(fact: Fact, { all }: Limits): Fact {
  return fact.at < all ? { ...fact, at: all, day: dayOf(all) } : fact;
}

/** Nothing is confirmed any more. Only the server knows about official tests: it tells again. */
async function restart(page: Page): Promise<void> {
  await openPacks(page);
  page.drop("meta", "count");
  page.drop("meta", "digest");
  const [runs, events, exams, settings] = await Promise.all([
    page.ids("runs"),
    page.ids("events"),
    page.ids("exams"),
    page.ids("settings"),
  ]);
  for (const id of [...runs, ...events, ...settings]) {
    page.put("outbox", id, 1);
    page.drop("refused", id);
  }
  for (const id of exams) page.drop("exams", id);
}

/**
 * Moves what a guest did to the account they opened, in steps that can stop anywhere and be
 * taken up again at the next start.
 */
export async function handOver(
  guest: Disk,
  user: number | "guest",
  diskOf: (user: number) => Promise<Disk>,
): Promise<void> {
  let heir = await guest.look((page) => page.get("meta", "heir"));
  if (heir === undefined) {
    if (user === "guest" || (await guest.look((page) => page.ids("outbox"))).length === 0) return;
    heir = user;
    // The name comes first: once a part has moved, the rest cannot go to somebody else.
    await guest.change((page) => Promise.resolve(page.put("meta", "heir", user)));
  }
  const left = await guest.look(async (page) => {
    const [runs, ids, keys, events, settings] = await Promise.all([
      allRuns(page),
      page.ids("keys"),
      page.all("keys"),
      page.all("events"),
      page.all("settings"),
    ]);
    return { runs, keys: new Map(ids.map((id, index) => [id, keys[index]])), events, settings };
  });

  const disk = await diskOf(heir);
  await disk.change(async (page) => {
    const [events, runs] = await Promise.all([page.all("events"), allRuns(page)]);
    const limits = limitsOf(events);
    const known = new Set(runs.map(({ id }) => id));
    for (const run of left.runs) {
      // Here already when the last attempt stopped halfway.
      if (run.at < limits.all || known.has(run.id)) continue;
      const keys = left.keys.get(run.id);
      page.put("runs", run.id, run);
      if (keys !== undefined && run.at >= limits.keys) page.put("keys", run.id, keys);
      page.put("outbox", run.id, 1);
    }
    for (const event of left.events) {
      // What a guest erased is gone already. It must not erase what the account has.
      if (erases(event) || isGone(event, limits)) continue;
      if (events.some(({ id }) => id === event.id)) continue;
      page.put("events", event.id, event);
      const body = left.keys.get(event.id);
      if (body !== undefined) page.put("keys", event.id, body);
      page.put("outbox", event.id, 1);
    }
    for (const { key, value } of left.settings) {
      if (await page.get("settings", key)) continue;
      // As old as can be: what the account has chosen on another device wins.
      page.put("settings", key, { key, value, at: 1 });
      page.put("outbox", key, 1);
    }
  });

  await guest.change(async (page) => {
    await openPacks(page);
    for (const { id } of left.runs) dropFact(page, "runs", id);
    for (const { id } of left.events) dropFact(page, "events", id);
    for (const { key } of left.settings) {
      page.drop("settings", key);
      page.drop("outbox", key);
    }
    page.drop("meta", "heir");
  });
}
