/** What the steps and the keys of the road say. Both views show the same things. */
import type { Streak } from "../../game/types";
import type { Course, Names, PathState, Stop, StopKind, StopState, Unit } from "../../learn/types";
import type { Settings } from "../../model";
import { m } from "../../paraglide/messages";
import { getLocale } from "../../paraglide/runtime";

export interface Item {
  readonly name: string;
  /** What the name does not say, in a few words. */
  readonly task: string;
  readonly time: string;
  /** Two words for when it is still to come. */
  readonly hint: string;
  readonly state: StopState["state"];
  /** Nothing where there are none to win. */
  readonly stars?: number;
  /** Nobody has to do it: the way goes past it. */
  readonly extra: boolean;
  /** Where to type it, or nothing if it is closed. */
  readonly place?: string;
  /** Some of it is behind: whoever types it goes on. */
  readonly begun?: boolean;
}

/** What stands after the last item: the next unit, or the end. */
export interface Prize {
  readonly name: string;
  readonly hint: string;
}

/** A row of items and where the ball is among them. */
export interface Row {
  readonly items: readonly Item[];
  /** Where the ball stands, or -1 when it is somewhere else. */
  readonly here: number;
  readonly prize: Prize;
}

/** What a long exercise can save. A single day is not worth it: one stop today gives as many. */
export const repairOf = ({ repair }: Streak): Streak["repair"] =>
  repair && repair.days > 1 ? repair : undefined;

const KINDS: Readonly<Record<StopKind, readonly [name: () => string, task?: () => string]>> = {
  keys: [m.path_keys, m.path_keys_task],
  mix: [m.path_mix, m.path_mix_task],
  combos: [m.path_combos, m.path_combos_task],
  words: [m.path_words],
  sentences: [m.path_sentences],
  text: [m.path_text, m.path_text_task],
  review: [m.path_review, m.path_review_task],
  sprint: [m.path_sprint, m.path_sprint_task],
  rain: [m.path_rain, m.path_rain_task],
  echo: [m.path_echo, m.path_echo_task],
  beat: [m.path_beat, m.path_beat_task],
  challenge: [m.path_challenge],
  hard: [m.path_hard],
};

const HINTS: Partial<Record<StopKind, () => string>> = {
  challenge: m.path_challenge_hint,
  hard: m.path_hard_hint,
};

/** In the language of the interface. The texts to type have straight apostrophes, names do not. */
export const named = (names: Names): string => curved(names[getLocale()] ?? names["en"] ?? "");

/** The apostrophe of print. In a text to type it stays as it is on the key. */
export const curved = (text: string): string => text.replaceAll("'", "’");

/** A unit has the number that it has in its section. The first one says which section that is. */
export function spotOf({ sections, branches }: Course, unit: Unit): string {
  const group = [...sections, ...branches].find(({ id }) => id === unit.group);
  const before = group?.units.indexOf(unit) ?? 0;
  return group && before === 0 ? named(group.names) : m.path_next_unit({ number: before + 1 });
}

/** What goes on after the last unit: the branch that is open, or the choice of one. */
export function afterPath(
  { course, finished }: Pick<PathState, "course" | "finished">,
  open: Settings["branch"],
): string | undefined {
  if (!finished) return undefined;
  const branch = course.branches.find(({ id }) => id === open[course.language]);
  return branch ? named(branch.names) : m.path_choose();
}

/** `2 minutes`, `30 seconds`, or `2 min` where there is little room. */
export const lasting = (minutes: number, unitDisplay: "long" | "short" = "long"): string =>
  new Intl.NumberFormat(getLocale(), {
    style: "unit",
    unit: minutes < 1 ? "second" : "minute",
    unitDisplay,
  }).format(minutes < 1 ? Math.round(60 * minutes) : minutes);

/** The short name of a day of the week, some days from a date. */
export function weekday(day: string, days = 0, length: "short" | "long" = "short"): string {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + days);
  // A day is only a date: with a time zone it could become the one before.
  return new Intl.DateTimeFormat(getLocale(), { weekday: length, timeZone: "UTC" }).format(date);
}

const taskOf = ({ kind, needed }: Stop, added: boolean) => {
  if (added) return m.path_review_added();
  return kind === "challenge" && needed
    ? m.path_challenge_task({ needed })
    : (KINDS[kind][1]?.() ?? "");
};

function itemOf({ stop, place, state, stars, review }: StopState): Item {
  const [name] = review ? KINDS.review : KINDS[stop.kind];
  return {
    name: name(),
    task: taskOf(stop, review),
    time: lasting(stop.minutes),
    hint: HINTS[stop.kind]?.() ?? lasting(stop.minutes, "short"),
    state,
    stars,
    extra: stop.kind === "hard",
    ...(state !== "later" && { place }),
  };
}

/** The stops of a unit. */
export function rowOf(path: Pick<PathState, "stateOf" | "stopsOf">, unit: Unit, prize: Prize): Row {
  const items = path.stopsOf(unit).map(itemOf);
  const now = path.stateOf(unit) === "now";
  return { items, here: now ? items.findIndex(({ state }) => state === "now") : -1, prize };
}

/** Stars won in a unit. What nobody has to do does not count. */
export function starsIn(stops: readonly StopState[]): {
  readonly won: number;
  readonly all: number;
} {
  const counted = stops.filter(({ stop }) => stop.kind !== "hard");
  return { won: counted.reduce((sum, { stars }) => sum + stars, 0), all: 3 * counted.length };
}

/** The last item that is behind, when the ball is not there to say it. */
export const behind = (items: readonly Item[]): number =>
  items.findLastIndex(({ state }) => state === "done");

/** Letters of its longest line: a name is as large as they allow. A short one stays on one line. */
export const widest = (name: string): number =>
  name.length < 9 ? name.length : Math.max(...name.split(" ").map(({ length }) => length));

/** An m takes the room of a letter and a half: without it, a name could need a line more. */
const roomOf = (text: string): number => text.length + 0.5 * (text.match(/[mw]/giu)?.length ?? 0);

/** The same for the name of a unit, which has room for two lines where one would make it small. */
export function widestOfTwo(name: string): number {
  if (name.length <= 14) return roomOf(name);
  const spaces = Array.from(name.matchAll(/ /gu), ({ index }) => index);
  const halves = spaces.map((at) => [name.slice(0, at), name.slice(at + 1)].map(roomOf));
  return Math.min(roomOf(name), ...halves.map((two) => Math.max(...two)));
}

/** Parts of its size: how wide a letter is, how much further right each line begins, its height. */
const [LETTER, SHIFT, LINE] = [0.6, 0.46, 1.1];
/** In design pixels: the size of what is written below a name, and where it begins without one. */
const [HINT, BEGIN] = [19, 37];
/** Nothing is written smaller than this, in pixels. */
const SMALLEST = 16;

/** The part of a box that is in sight, and one design pixel, in pixels. */
interface Room {
  readonly width: number;
  readonly height: number;
  /** A larger name needs no more lines. */
  readonly enough: number;
  readonly d: number;
}

/**
 * How the end of a row is written, and whether its hint is whole below the name. A guess, on the
 * large side.
 */
export function written({ name, hint }: Prize, { width, height, enough, d }: Room) {
  const fit = fitted(name, width - Math.max(38 * d + 8, 0.25 * width), 0.7 * height, enough);
  const begin = BEGIN * d + SHIFT * fit.size * fit.lines.length;
  const wide = 0.5 * Math.max(SMALLEST, HINT * d) * (roomOf(hint) + 1);
  return { ...fit, whole: begin + wide <= width };
}

/**
 * The lines on which a name can be written largest in a leaning box, and that size, in pixels.
 * It never needs more than `enough`, and one more line has to be worth it, or to make it whole.
 */
export function fitted(name: string, width: number, height: number, enough: number) {
  let best = { lines: [name], size: 0 };
  // From the longest lines to the shortest, so that a name is broken only if it helps.
  for (let most = name.length; most > 0; most--) {
    const lines: string[] = [];
    for (const word of name.split(" ")) {
      const longer = `${lines.at(-1)} ${word}`;
      if (lines.length > 0 && longer.length <= most) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    const wide = Math.max(...lines.map((line, index) => LETTER * roomOf(line) + SHIFT * index));
    const size = Math.min(width / wide, height / (LINE * lines.length), enough);
    const more = lines.length > best.lines.length && best.size >= SMALLEST ? 1.25 : 1;
    if (size > more * best.size) best = { lines, size };
  }
  return best;
}

/** What the steps and the road are given. */
export interface ViewProps {
  readonly row: Row;
  /** Where the ball was, when it has just moved on: -1 is before the first. */
  readonly from?: number | undefined;
  /** Beats a minute of the rank. */
  readonly tempo: number;
  /** Something comes before the first item: the ball has a way behind it. */
  readonly entered: boolean;
  /** The colour of what comes next. */
  readonly next: string;
}
