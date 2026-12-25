/**
 * People who do not exist, for whoever looks at a page during development: `/?as=twentieth`. What
 * they have typed is made by the same functions as everybody's. A build has nothing of this.
 */
import type { Info } from "../api/generated/Info";
import { inflated, unpack } from "../engine/log";
import { scoreOf } from "../engine/replay";
import { below, type Random, randomFrom } from "../engine/typist";
import { Typing } from "../engine/typing";
import { dayOf } from "../game/calendar";
import { loadCourse, loadLayout } from "../learn/content";
import { courseFor } from "../learn/keyboard";
import { branchPathOf, findStop, pathOf } from "../learn/path";
import { textFor } from "../learn/texts";
import type { Course, Layout, PathState } from "../learn/types";
import type { Event, Exam, Glue, Run, Settings, Stroke } from "../model";
import { Memory } from "../store/disk";
import { Ledger } from "../store/ledger";
import type { Store } from "../store/store";
import { newId } from "./id";

interface Person {
  /** Days since the first one, today included. */
  readonly days: number;
  /** Stops in a day. */
  readonly stops: number;
  /** Days ago in which nothing was typed. Today is 0. */
  readonly missed: readonly number[];
  /** What was bought, in this order. */
  readonly bought?: readonly (readonly [item: string, price: number])[];
  readonly settings?: Partial<Settings>;
  /** Wins the hard challenge of every section, and a pause with it. */
  readonly hard?: boolean;
  /** Types official tests, one every fourth day. */
  readonly exams?: boolean;
  /** Lives as the people of `learners` do, and learns: it takes some seconds. */
  readonly learns?: boolean;
}

export const PEOPLE: Readonly<Record<string, Person>> = {
  // The first time, before anything has been typed.
  nobody: { days: 0, stops: 0, missed: [] },
  first: { days: 1, stops: 3, missed: [] },
  // A pause has saved one of the last days, and today is still to come.
  twentieth: { days: 20, stops: 7, missed: [0, 2], hard: true, bought: [["ball.lemon", 300]] },
  sixtieth: {
    days: 60,
    stops: 8,
    missed: [31, 32, 33],
    hard: true,
    exams: true,
    bought: [
      ["ball.tennis", 1200],
      ["trail.ribbon", 800],
      ["title.owl", 1500],
    ],
    settings: { ball: "ball.tennis", trail: "trail.ribbon", title: "title.owl", boards: true },
  },
  // Every unit is behind, and a branch has begun.
  finished: {
    days: 100,
    stops: 8,
    missed: [],
    hard: true,
    exams: true,
    settings: { boards: true },
  },
  // Yesterday was missed, there are no pauses, and only the long exercise can save the days before.
  saving: { days: 14, stops: 6, missed: [0, 1] },
  rich: {
    days: 90,
    stops: 12,
    missed: [],
    hard: true,
    exams: true,
    bought: [
      ["ball.planet", 20_000],
      ["colours.citrus", 13_000],
      ["plate.piano", 7000],
    ],
    settings: {
      ball: "ball.planet",
      colours: "colours.citrus",
      plate: "plate.piano",
      boards: true,
    },
  },
  // Four months of somebody whom exercises on slow pairs help a lot: the page about them says so.
  measured: {
    days: 126,
    stops: 0,
    missed: [],
    learns: true,
  },
};

const DAY = 86_400_000;
const KEY = "battuta-as";

/** The person that the address asks for, until this tab is closed or the address says `?as=`. */
export async function personIn(
  { search }: Location,
  { language = "en", layout = "us" }: Partial<Settings>,
): Promise<{ store: Store; info: Info } | undefined> {
  const asked = new URLSearchParams(search).get("as");
  if (asked !== null) sessionStorage.setItem(KEY, asked);
  const name = asked ?? sessionStorage.getItem(KEY) ?? "";
  if (name === "") return undefined;
  const person = PEOPLE[name];
  if (!person) throw new Error(`?as= knows only ${Object.keys(PEOPLE).join(", ")}`);
  const store = await storeOf(person, language, layout, Date.now());
  const me = { id: 1, name: "Marta", role: "user", passkeys: 0, duels: 0 } as const;
  const info: Info = {
    version: "development",
    setup: false,
    guests: true,
    boards: true,
    language: "en",
    password: 10,
    contact: "",
    now: Date.now(),
    hidden: {},
    me: person.days > 0 ? me : null,
  };
  return { store, info };
}

/** It keeps what is changed until the page is read again, and never asks a server. */
export async function storeOf(
  person: Person,
  language: string,
  layout: string,
  now: number,
): Promise<Store> {
  const keyboard = await loadLayout(layout);
  const life = await liveOf(person, courseFor(await loadCourse(language), keyboard), keyboard, now);
  const disk = new Memory();
  await disk.change(async (page) => {
    for (const run of life.runs) page.put("runs", run.id, run);
    for (const event of life.events) page.put("events", event.id, event);
    for (const exam of life.exams) page.put("exams", exam.id, exam);
    const settings = { ...person.settings, ...(person.days > 0 && { language, layout }) };
    for (const [key, value] of Object.entries(settings))
      page.put("settings", key, { key, value, at: 1 });
  });
  const ledger = new Ledger(disk, 0, Date.now);
  return {
    read: () => ledger.read(),
    addRun: async (run) => {
      await ledger.addRun(run);
    },
    addEvent: async (event) => {
      await ledger.addEvent(event);
      if (event.kind === "erase" || event.kind === "reset")
        for (const { id, at } of life.runs) if (at < event.data.before) life.strokes.delete(id);
    },
    set: async (key, value) => {
      await ledger.set(key, value);
    },
    async strokes(run) {
      const keys = await ledger.keysOf(run);
      return keys ? unpack(keys) : (life.strokes.get(run) ?? []);
    },
    async text(id) {
      const body = await ledger.keysOf(id);
      return body === undefined ? undefined : inflated(body);
    },
    sync: () => Promise.resolve(false),
    unsent: () => Promise.resolve(0),
    close: () => undefined,
  };
}

async function liveOf(person: Person, course: Course, layout: Layout, now: number) {
  if (person.learns) {
    const [{ live }, { HELPED }] = await Promise.all([
      import("../learners/learner"),
      import("../learners/people"),
    ]);
    const own = { ...HELPED, language: course.language, keyboard: layout.id };
    const noon = new Date(now).setUTCHours(12, 0, 0, 0);
    return live(own, person.days - 1, 2, noon - (person.days - 1) * DAY);
  }
  const random = randomFrom(7);
  const runs: Run[] = [];
  const events: Event[] = [];
  const exams: Exam[] = [];
  /** Packing hundreds of them would take seconds, and nearly nobody asks for one. */
  const typed = new Map<string, readonly Stroke[]>();
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const { language } = course;

  /** First the path, then one branch after the other, each from the unit that is open. */
  const roads = [undefined, ...course.branches.filter(({ units }) => units.length > 0)];
  let unit = course.units[0]?.id ?? "";
  const pathNow = (): PathState | undefined => {
    // The runs before this unit change nothing, and with all of them it would take ten times as long.
    const latest = runs.slice(-60);
    const start = { id: "", at: 0, day: "", kind: "start", data: { language, unit } } as const;
    const [branch] = roads;
    const path = branch
      ? branchPathOf(course, branch, latest, [start])
      : pathOf(course, latest, [start]);
    if (path?.finished && roads.length > 1) {
      roads.shift();
      unit = "";
      return pathNow();
    }
    unit = path?.unit.id ?? "";
    return path;
  };

  const type = async (
    place: string,
    usual: number,
    at: number,
    day: number,
  ): Promise<Run | undefined> => {
    const found = findStop(course, place);
    if (!found) return undefined;
    const seed = runs.filter((run) => run.place === place).length;
    const request = { course, layout, usual, seed, hidden: new Set<string>(), slow: [] };
    const { lines, glue } = await textFor({ ...request, ...found });
    const text = lines.join(glue);
    const careful = found.stop.needed !== undefined;
    // Now and then somebody is tired, and a review follows.
    const slips = careful ? 0.02 : random() < 0.1 ? 0.2 : 0.055 - 0.0004 * day;
    const strokes = typedBy(random, text, glue, speedOn(day), slips);
    const score = scoreOf(text, "stop", strokes, glue);
    const taken = Math.round((found.stop.kind === "rain" ? 0.93 : 0) * lines.length);
    const id = newId(at);
    typed.set(id, strokes);
    return {
      id,
      at,
      day: dayOf(at),
      place,
      language,
      layout: layout.id,
      lines,
      glue,
      manner: "stop",
      grain: 1,
      score: taken > 0 ? { ...score, words: { taken, all: lines.length } } : score,
    };
  };

  for (let day = 0; day < person.days; day++) {
    const ago = person.days - 1 - day;
    if (person.missed.includes(ago)) continue;
    // In the evening. Today it was a moment ago.
    let at =
      ago === 0 ? Math.max(midnight, now - 3_600_000) : midnight - ago * DAY + 18 * 3_600_000;
    const keep = (run: Run | undefined) => {
      if (!run) return;
      runs.push(run);
      at += run.score.time + 20_000;
    };
    for (let count = 0; count < person.stops; count++) {
      const before = unit;
      const path = pathNow();
      if (!path) break;
      const place = path.stopsOf(path.unit)[path.at]?.place;
      if (place) keep(await type(place, path.usual, at, day));
      const group = course.units.find(({ id }) => id === before)?.group;
      if (person.hard && group && path.unit.group !== group)
        keep(await type(`hard:${group}`, path.usual, at, day));
    }
    if (person.exams && day >= 24 && day % 4 === 0) {
      const speed = speedOn(day) * (0.94 + 0.12 * random());
      exams.push({
        id: newId(at),
        at,
        day: dayOf(at),
        language,
        layout: layout.id,
        speed,
        accuracy: 95 + below(random, 5),
        passage: day % 12 === 0,
      });
    }
  }
  const at = runs.at(-1)?.at ?? now;
  for (const [item, price] of person.bought ?? [])
    events.push({ id: newId(at), at, day: dayOf(at), kind: "buy", data: { item, price } });
  return { runs, events, exams, strokes: typed };
}

/** Letters a minute: quickly better at first, then slowly. */
const speedOn = (day: number): number => 45 + 210 * (1 - Math.exp(-day / 30));

/** Movements that this person has not learnt well, in both languages. */
const HARD = new Set(["ch", "gl", "sc", "br", "th", "wh", "my", "ce", "ec", "un"]);
/** Words that they have to think about, in both languages. */
const LONG = new Set(["quando", "sempre", "questo", "there", "every", "about"]);
/** The row of the key that is struck instead: one of its neighbours. */
const ROWS = ["1234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm,."];

function besides(random: Random, letter: string): string {
  const key = letter.toLowerCase();
  const row = ROWS.find((one) => one.includes(key)) ?? "vbn";
  const at = Math.max(0, row.indexOf(key));
  return row[at + (random() < 0.5 ? 1 : -1)] ?? row[at === 0 ? 1 : at - 1] ?? "b";
}

function typedBy(random: Random, text: string, glue: Glue, speed: number, slips: number): Stroke[] {
  const typing = new Typing(text, "stop", glue);
  const strokes: Stroke[] = [];
  const pause = 60_000 / speed;
  const inWord = typing.cells.map(() => 1);
  for (const { 0: word, index } of text.matchAll(/\p{L}+/gu))
    if (LONG.has(word)) inWord.fill(1.5, index, index + word.length);
  let at = 0;
  const press = (key: string, time: number) => {
    if (strokes.length > 0) at += Math.round(time);
    strokes.push({ key, at, hold: Math.round(70 + 50 * random()) });
    typing.type(key);
  };
  while (!typing.finished) {
    const letter = typing.cells[typing.position] ?? "";
    const pair = `${typing.cells[typing.position - 1] ?? ""}${letter}`;
    const hard = HARD.has(pair) ? 1.8 : 1;
    // Most pauses are alike, and a few are long.
    const time =
      pause *
      hard *
      (inWord[typing.position] ?? 1) *
      (0.6 + 0.5 * random() + (random() < 0.04 ? 2 : 0));
    const slip = random() < slips * hard;
    if (slip) press(besides(random, letter), time);
    // Whoever hits the wrong key stops for a moment before the right one.
    press(letter, time + (slip ? 150 + 150 * random() : 0));
  }
  return strokes;
}
