/**
 * Random stories about several devices and a server, to find what breaks the sync.
 *
 * The server here follows docs/architecture.md, "Sync", and not the code of the browser. The
 * network loses and repeats messages, tabs die between any two writes, clocks are wrong, and
 * somebody restores an old backup without telling anybody.
 */
import { ApiError } from "../api/client";
import type { EventRecord } from "../api/generated/EventRecord";
import type { ExamRecord } from "../api/generated/ExamRecord";
import type { RunRecord } from "../api/generated/RunRecord";
import type { SettingRecord } from "../api/generated/SettingRecord";
import type { SyncReply } from "../api/generated/SyncReply";
import type { SyncRequest } from "../api/generated/SyncRequest";
import type { Event, Run } from "../model";
import { digestOf } from "./digest";
import { type Disk, Memory, type Page } from "./disk";
import { Ledger, allRuns } from "./ledger";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
export const USER = 7;
/** Small, so that short stories have packs too. */
const PACK = 3;

/** Another copy each time: devices and server must not share a single object. */
function copy<Value>(value: Value): Value {
  const other: Value = JSON.parse(JSON.stringify(value));
  return other;
}

const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);

/** Small and quick: the same number gives the same story. */
export class Chance {
  #state: number;

  constructor(seed: number) {
    this.#state = Math.imul(seed + 1, 0x9e3779b1);
  }

  /** From 0 to 1, without 1. */
  next(): number {
    this.#state = (this.#state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(this.#state ^ (this.#state >>> 15), this.#state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  }

  below(limit: number): number {
    return Math.floor(this.next() * limit);
  }

  is(share: number): boolean {
    return this.next() < share;
  }

  of<Value>(values: readonly Value[]): Value {
    const value = values[this.below(values.length)];
    if (value === undefined) throw new Error("nothing to choose from");
    return value;
  }
}

/** A fact, and the value of the clock when it was stored. */
interface Placed<Row> {
  place: number;
  row: Row;
}

/** Everything that a backup holds. */
interface Shelf {
  clock: number;
  runs: Placed<RunRecord>[];
  events: Placed<EventRecord>[];
  settings: Placed<SettingRecord>[];
  exams: Placed<ExamRecord>[];
  /** Places that settings had before they moved to the end. */
  left: number[];
}

const erases = ({ kind }: EventRecord) => kind === "erase" || kind === "reset";
/** What erases is never erased. */
const stays = (event: EventRecord) => erases(event) || event.kind === "drop";
const before = ({ data }: EventRecord): number => Object(data).before;
const textOfEvent = ({ data }: EventRecord): string => Object(data).id;

const isOnOne = ({ place }: Pick<Run, "place">, texts: ReadonlySet<string>): boolean =>
  texts.has(/^text:([^.]+)/u.exec(place)?.[1] ?? "");

function withoutKeys(run: RunRecord): RunRecord {
  const { keys: _, ...rest } = run;
  return rest;
}

function withoutBody(event: EventRecord): EventRecord {
  const { body: _, ...data } = Object(event.data);
  return { ...event, data };
}

export class Server {
  shelf: Shelf = { clock: 0, runs: [], events: [], settings: [], exams: [], left: [] };
  now = Date.UTC(2026, 11, 25);
  /** Facts in one answer. */
  page = 500;

  /** The next place: the clock follows the time, or a restored backup would give the same twice. */
  #place(): number {
    this.shelf.clock = Math.max(this.shelf.clock + 1, this.now);
    return this.shelf.clock;
  }

  #limit(kinds: readonly string[]): number {
    return this.shelf.events
      .filter(({ row }) => kinds.includes(row.kind))
      .reduce((limit, { row }) => Math.max(limit, before(row)), 0);
  }

  #obey(): void {
    const all = this.#limit(["reset"]);
    const keys = this.#limit(["reset", "erase"]);
    const { shelf } = this;
    shelf.runs = shelf.runs.filter(({ row }) => row.at >= all);
    shelf.exams = shelf.exams.filter(({ row }) => row.at >= all);
    shelf.events = shelf.events.filter(({ row }) => row.at >= all || stays(row));
    for (const { row } of shelf.runs) if (row.at < keys) delete row.keys;
  }

  /** Texts that are gone, with their names. */
  #drop(): void {
    const { shelf } = this;
    const drops = shelf.events.filter(({ row }) => row.kind === "drop");
    const dropped = new Set(drops.map(({ row }) => textOfEvent(row)));
    const gone = shelf.events.filter(
      ({ row }) => row.kind === "text" && dropped.has(textOfEvent(row)),
    );
    shelf.left.push(...gone.map(({ place }) => place));
    shelf.events = shelf.events.filter((one) => !gone.includes(one));
    for (const one of shelf.runs) {
      if (isOnOne(one.row, dropped)) one.row = { ...withoutKeys(one.row), lines: [] };
    }
  }

  #store(request: SyncRequest): string[] {
    const { shelf } = this;
    const latest = this.now + DAY;
    const refused: string[] = [];
    for (const row of request.events) {
      if (row.at > latest || (erases(row) && before(row) > latest)) {
        refused.push(row.id);
      } else if (!shelf.events.some((known) => known.row.id === row.id)) {
        shelf.events.push({ place: this.#place(), row });
      }
    }
    this.#drop();
    for (const row of request.settings) {
      const known = shelf.settings.find((one) => one.row.key === row.key);
      const lost = known !== undefined && row.at <= known.row.at;
      // Whoever lost hears who won, even if they have been told before.
      if (lost && known.place > request.cursor) continue;
      if (known) shelf.left.push(known.place);
      shelf.settings = shelf.settings.filter((one) => one !== known);
      shelf.settings.push({
        place: this.#place(),
        row: lost
          ? known.row
          : { ...row, at: Math.min(row.at, Math.max(this.now, (known?.row.at ?? 0) + 1)) },
      });
    }
    for (const row of request.runs) {
      const known = shelf.runs.find((one) => one.row.id === row.id);
      if (row.at > latest) refused.push(row.id);
      else if (!known) shelf.runs.push({ place: this.#place(), row });
      else if (row.keys !== undefined) known.row.keys = row.keys;
    }
    this.#drop();
    this.#obey();
    return refused;
  }

  answer(received: SyncRequest): SyncReply {
    const request = copy(received);
    if (request.user !== USER) throw new ApiError("unauthorized");
    const refused = this.#store(request);
    const { shelf } = this;
    const { cursor, latest = cursor } = request;
    const again: SyncReply = {
      cursor: 0,
      latest: 0,
      runs: [],
      events: [],
      settings: [],
      exams: [],
      more: false,
      again: true,
      refused,
    };
    const places = [shelf.runs, shelf.events, shelf.settings, shelf.exams].flatMap((rows) =>
      rows.map(({ place }) => place),
    );
    const given = new Set([0, shelf.clock, ...shelf.left, ...places]);
    if (!given.has(cursor) || !given.has(latest)) return again;

    const after = places.filter((place) => place > cursor).toSorted((one, other) => one - other);
    const more = after.length > this.page;
    const end = (more ? after[this.page - 1] : undefined) ?? shelf.clock;
    const told = <Row>(rows: Placed<Row>[]) =>
      rows.filter(({ place }) => place > cursor && place <= end).map(({ row }) => row);
    const reply = copy({
      ...again,
      cursor: end,
      latest: shelf.clock,
      runs: told(shelf.runs).map(withoutKeys),
      events: told(shelf.events),
      settings: told(shelf.settings),
      exams: told(shelf.exams),
      more,
      again: false,
    });
    // With more to come, or with a reset on its way, the browser cannot have the same runs yet.
    if (cursor === 0 || more || reply.events.some(({ kind }) => kind === "reset")) return reply;
    const had = shelf.runs.filter(({ place }) => place <= cursor).map(({ row }) => row.id);
    const agrees = had.length === request.count && digestOf(had) === request.digest;
    return agrees ? reply : again;
  }

  /** The way that official tests reach a person: judged and stored by the server alone. */
  addExam(id: string): void {
    const { shelf, now } = this;
    const fact = { id, at: now, day: dayOf(now), language: "it", layout: "it" };
    shelf.runs.push({
      place: this.#place(),
      row: {
        ...fact,
        id: `${id}-run`,
        place: `exam:${id}`,
        lines: ["prova"],
        glue: " ",
        manner: "flow",
        score: 1,
        grain: 1,
      },
    });
    shelf.exams.push({
      place: this.#place(),
      row: { ...fact, speed: 200, accuracy: 97, passage: false, counts: true },
    });
  }
}

/** A disk that stops in the middle of the work, like a tab that somebody closes. */
export class Fuse implements Disk {
  readonly #disk: Disk;
  readonly lasting = true;
  /** Works that it still does. */
  left: number;
  /** Whether the last one reaches the disk before everything stops. */
  readonly written: boolean;

  constructor(disk: Disk, left = Number.POSITIVE_INFINITY, written = false) {
    this.#disk = disk;
    this.left = left;
    this.written = written;
  }

  look<Result>(work: (page: Page) => Promise<Result>): Promise<Result> {
    return this.#burn(() => this.#disk.look(work));
  }

  change<Result>(work: (page: Page) => Promise<Result>): Promise<Result> {
    return this.#burn(() => this.#disk.change(work));
  }

  async #burn<Result>(work: () => Promise<Result>): Promise<Result> {
    this.left -= 1;
    if (this.left > 0) return work();
    if (this.left === 0 && this.written) await work();
    // Nobody hears from a dead tab again.
    return new Promise(() => undefined);
  }

  close(): void {
    this.#disk.close();
  }
}

/** All the promises that can go on without a message have done so. */
const quiet = () => new Promise<void>((resolve) => setImmediate(resolve));

interface Message {
  readonly request: SyncRequest;
  readonly tab: Tab;
  reply?: SyncReply;
  readonly resolve: (reply: SyncReply) => void;
  readonly reject: (error: Error) => void;
}

interface Tab {
  readonly device: Device;
  readonly fuse: Fuse;
  readonly ledger: Ledger;
  syncing: boolean;
}

interface Device {
  readonly disk: Memory;
  /** How wrong its clock is. */
  readonly drift: number;
  tabs: Tab[];
}

/** What the disk of a device holds in the end. */
interface Contents {
  runs: Map<string, Run>;
  keys: Set<string>;
  events: Map<string, Event>;
  exams: string[];
  settings: Map<string, SettingRecord>;
  outbox: string[];
  refused: string[];
}

const contentsOf = (disk: Disk): Promise<Contents> =>
  disk.look(async (page) => ({
    runs: new Map((await allRuns(page)).map((run) => [run.id, run])),
    keys: new Set(await page.ids("keys")),
    events: new Map((await page.all("events")).map((event) => [event.id, event])),
    exams: await page.ids("exams"),
    settings: new Map((await page.all("settings")).map((setting) => [setting.key, setting])),
    outbox: await page.ids("outbox"),
    refused: await page.ids("refused"),
  }));

/** In the order of their names, whoever wrote them. */
const fieldsOf = (row: object): string =>
  JSON.stringify(Object.entries(row).toSorted(([one], [other]) => (one < other ? -1 : 1)));

/** The same text for the same rows, in any order. */
const textOf = (rows: Iterable<object>): string => Array.from(rows, fieldsOf).toSorted().join("\n");

export interface Options {
  readonly seed: number;
  readonly steps: number;
}

/** Tells one story to its end, and throws when devices and server do not agree. */
export async function tellStory({ seed, steps }: Options): Promise<void> {
  const wrong = (what: string): never => {
    throw new Error(`story ${seed}, ${steps} steps: ${what}`);
  };
  const chance = new Chance(seed);
  const server = new Server();
  server.page = chance.of([3, 10, 500]);
  const messages: Message[] = [];
  let backups = [copy(server.shelf)];

  /** What was surely on a disk, by id. */
  const kept = new Map<string, { fact: Run | Event; device: Device }>();
  /** Texts of one's own that somebody has dropped. */
  const dropped = new Set<string>();
  /** Every `before` that somebody asked for, obeyed or not. */
  const asked = { reset: 0, erase: 0 };
  /** Not in every story: an erasure hides whatever was lost before it. */
  const erasing = chance.is(0.4);
  /** Not in every story either: starting again hides a wrong count. */
  const restoring = chance.is(0.7);
  let made = 0;

  const open = (device: Device): Tab => {
    const fuse = new Fuse(
      device.disk,
      chance.is(0.7) ? 1 + chance.below(40) : Number.POSITIVE_INFINITY,
      chance.is(0.5),
    );
    const ledger = new Ledger(fuse, USER, () => server.now + device.drift, PACK);
    return { device, fuse, ledger, syncing: false };
  };
  const devices: Device[] = Array.from({ length: 2 + chance.below(2) }, () => {
    const device: Device = {
      disk: new Memory(),
      drift: chance.of([0, 0, 0, -400 * DAY, -2 * HOUR, 5000, 20 * HOUR, 6 * DAY]),
      tabs: [],
    };
    device.tabs = Array.from({ length: 1 + chance.below(2) }, () => open(device));
    return device;
  });

  const sync = (tab: Tab) => {
    if (tab.syncing) return;
    tab.syncing = true;
    const post = (request: SyncRequest) =>
      new Promise<SyncReply>((resolve, reject) => {
        messages.push({ request, tab, resolve, reject });
      });
    void tab.ledger
      .sync(post)
      .catch((error: unknown) => {
        // The backup was restored twice during one conversation: the next one goes on.
        if (!(error instanceof ApiError) && !String(error).includes("do not agree")) throw error;
      })
      .finally(() => {
        tab.syncing = false;
      });
  };

  /** An answer of the server, which must not ask for everything without a reason. */
  const reach = (request: SyncRequest): SyncReply => {
    const reply = server.answer(request);
    if (reply.again && !erasing && !restoring) wrong("started again for nothing");
    return reply;
  };

  const textsOn = async ({ disk }: Device): Promise<string[]> => {
    const { events } = await contentsOf(disk);
    return [...events.values()].filter(({ kind }) => kind === "text").map(textOfEvent);
  };

  const act = async (tab: Tab): Promise<void> => {
    const { device, ledger } = tab;
    const at = server.now + device.drift;
    made += 1;
    const id = `${made.toString(16).padStart(8, "0")}-${seed}`;
    const keep = async (work: Promise<Run | Event>) => {
      const fact = await work;
      kept.set(fact.id, { fact, device });
    };
    const fact = { id, at, day: dayOf(at) };
    const dice = chance.next();
    if (dice < 0.6) {
      const texts = dice < 0.15 ? await textsOn(device) : [];
      void keep(
        ledger.addRun({
          ...fact,
          place: texts.length > 0 ? `text:${chance.of(texts)}.0.0` : "stop:it.fj.1",
          language: "it",
          layout: "it",
          lines: ["fj fj"],
          glue: " ",
          manner: "stop",
          score: { version: 1, typed: 5, right: 5, kept: 5, time: 900 },
          grain: 0.1,
          keys: `keys of ${id}`,
        }),
      );
    } else if (dice < 0.75) {
      void ledger.set(chance.of(["ball", "theme", "size"]), id);
    } else if (dice < 0.8) {
      const data = { id, title: id, author: "", body: `body of ${id}` };
      void keep(ledger.addEvent({ ...fact, kind: "text", data }));
    } else if (dice < 0.86) {
      // A person sees a text before they change it.
      const texts = await textsOn(device);
      if (texts.length === 0) return;
      const text = chance.of(texts);
      if (chance.is(0.5)) {
        const data = { id: text, title: id, author: "" };
        void keep(ledger.addEvent({ ...fact, kind: "text", data }));
      } else {
        dropped.add(text);
        void keep(ledger.addEvent({ ...fact, kind: "drop", data: { id: text } }));
      }
    } else if (dice < 0.9 || !erasing) {
      void keep(ledger.addEvent({ ...fact, kind: "buy", data: { item: id, price: 1 } }));
    } else {
      const kind = dice < 0.95 ? "erase" : "reset";
      const limit = at - chance.of([0, 0, HOUR, 5 * DAY]);
      asked[kind] = Math.max(asked[kind], limit);
      void ledger.addEvent({ ...fact, kind, data: { before: limit } });
    }
    await quiet();
  };

  const carry = (message: Message): void => {
    messages.splice(messages.indexOf(message), 1);
    if (chance.is(0.15)) {
      message.reject(new ApiError("offline"));
      return;
    }
    if (message.reply) {
      message.resolve(message.reply);
      return;
    }
    // The browser repeats a request by itself when a connection breaks at the right moment.
    if (chance.is(0.05)) reach(message.request);
    messages.push({ ...message, reply: reach(message.request) });
  };

  for (let step = 0; step < steps; step++) {
    server.now += 1000;
    const device = chance.of(devices);
    const tab = chance.of(device.tabs);
    const dice = chance.next();
    if (dice < 0.3) await act(tab);
    else if (dice < 0.45) sync(tab);
    else if (dice < 0.85 && messages.length > 0) carry(chance.of(messages));
    else if (dice < 0.9) server.now += chance.of([1, 1000, HOUR, DAY / 2]);
    else if (dice < 0.93) device.tabs[device.tabs.indexOf(tab)] = open(device);
    else if (dice < 0.95) server.addExam(`exam-${step}`);
    else if (dice < 0.98 || !restoring) backups.push(copy(server.shelf));
    else {
      const backup = chance.below(backups.length);
      server.shelf = copy(backups[backup] ?? server.shelf);
      backups = backups.slice(0, backup + 1);
    }
    await quiet();
  }

  // Now everything works, and enough time goes by for every clock that ran ahead.
  server.now += 10 * DAY;
  const settle = async () => {
    for (let round = 0; round < 4; round++) {
      for (const { disk, drift } of devices) {
        const ledger = new Ledger(disk, USER, () => server.now + drift, PACK);
        await ledger.sync((request) => Promise.resolve(reach(request)));
      }
    }
  };
  await settle();

  const { shelf } = server;
  const facts = {
    runs: textOf(shelf.runs.map(({ row }) => withoutKeys(row))),
    events: textOf(shelf.events.map(({ row }) => withoutBody(row))),
    exams: textOf(shelf.exams.map(({ row }) => ({ id: row.id }))),
    settings: textOf(shelf.settings.map(({ row }) => row)),
  };
  const keyLimit = Math.max(
    0,
    ...shelf.events.filter(({ row }) => erases(row)).map(({ row }) => before(row)),
  );
  // A tab can die before it writes a drop down.
  const gone = new Set(
    shelf.events.filter(({ row }) => row.kind === "drop").map(({ row }) => textOfEvent(row)),
  );
  for (const [index, { disk }] of devices.entries()) {
    const { runs, keys, events, exams, settings, outbox, refused } = await contentsOf(disk);
    const who = `device ${index}`;
    if (textOf(runs.values()) !== facts.runs) wrong(`${who} has other runs`);
    if (textOf(events.values()) !== facts.events) wrong(`${who} has other events`);
    if (textOf(settings.values()) !== facts.settings) wrong(`${who} has other settings`);
    if (outbox.length > 0) wrong(`${who} never sent ${outbox.join(", ")}`);
    if (textOf(exams.map((id) => ({ id }))) !== facts.exams) wrong(`${who} has other exams`);
    if (refused.length > 0) wrong(`${who} was refused ${refused.join(", ")}`);
    for (const { row } of shelf.events) {
      if (Object(row.data).body !== undefined && !keys.has(row.id)) wrong(`${who} lost ${row.id}`);
    }
    for (const id of keys) {
      if (events.has(id)) continue;
      const run = runs.get(id);
      if (!run || run.at < keyLimit || isOnOne(run, gone))
        wrong(`${who} still has the key log of ${id}`);
    }
  }

  const stored = new Map<string, RunRecord | EventRecord>(
    [...shelf.runs, ...shelf.events].map(({ row }) => [row.id, row]),
  );
  for (const [id, { fact, device }] of kept) {
    if (fact.at < asked.reset) continue;
    if ("kind" in fact && fact.kind === "text" && dropped.has(fact.data.id)) continue;
    if (!stored.has(id)) wrong(`${id} is lost`);
    if (!("place" in fact) || fact.at < asked.erase || isOnOne(fact, dropped)) continue;
    if (!(await contentsOf(device.disk)).keys.has(id)) wrong(`the key log of ${id} is lost`);
  }
  for (const { row } of shelf.settings) {
    if (row.at > server.now) wrong(`${row.key} is dated in the future`);
  }

  // Whoever changes a setting last, after having seen the others, is the one who counts.
  for (const { disk, drift } of devices) {
    server.now += 1;
    await new Ledger(disk, USER, () => server.now + drift, PACK).set("ball", `last ${drift}`);
    await settle();
    for (const other of devices) {
      const { settings } = await contentsOf(other.disk);
      if (settings.get("ball")?.value !== `last ${drift}`)
        wrong("the last change is not everywhere");
    }
  }
}
