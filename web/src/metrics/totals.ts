/** What several runs say together: where time goes, which mistakes, which keys, what rhythm. */
import params from "../../../shared/params.json" with { type: "json" };
import { LETTERS_IN_A_WORD } from "../model";
import { type Cause, CAUSES, type Mistake, MISTAKES, type Numbers } from "./run";
import type { Hand, Reach } from "./times";

const rules = params.metrics;

/** Seconds lost in each minute of typing, for each cause. */
export type LostTime = Readonly<Record<Cause, number>>;

/** Nothing while there is not even a pace to compare with. */
export function lostTime(numbers: readonly Numbers[]): LostTime | undefined {
  const sums: Record<Cause, number> = {
    mistakes: 0,
    letters: 0,
    starts: 0,
    hesitations: 0,
    marks: 0,
    space: 0,
    capitals: 0,
  };
  let time = 0;
  for (const { lost, sort, ...run } of numbers) {
    if (!lost || sort === "paced") continue;
    time += run.time;
    for (const cause of CAUSES) sums[cause] += lost[cause][1];
  }
  if (time === 0) return undefined;
  // Somebody can be quicker than usual at a space: then nothing is lost there.
  for (const cause of CAUSES) sums[cause] = (60 * Math.max(0, sums[cause])) / time;
  return sums;
}

/** `neighbour` is a key that touches the right one. */
export type MistakeKind = Mistake | "neighbour";

export interface Mistakes {
  /** Letters met, and how many went wrong at the first strike. */
  readonly strikes: number;
  readonly slips: number;
  /** The most frequent first. `key` is any other key that is not a neighbour. */
  readonly kinds: readonly { readonly kind: MistakeKind; readonly times: number }[];
  /** One key instead of another, only if it has happened more than once or twice. */
  readonly swaps: readonly {
    readonly wanted: string;
    readonly typed: string;
    readonly times: number;
  }[];
  /** How long it takes to notice one. */
  readonly noticed?: { readonly presses: number; readonly ms: number };
}

export function mistakesOf(numbers: readonly Numbers[], hand: Hand): Mistakes {
  const kinds = new Map<MistakeKind, number>();
  const count = (kind: MistakeKind, times: number) => {
    if (times > 0) kinds.set(kind, (kinds.get(kind) ?? 0) + times);
  };
  const swaps = new Map<string, { wanted: string; typed: string; times: number }>();
  let [strikes, slips, noticed, presses, ms] = [0, 0, 0, 0, 0];
  for (const one of numbers) {
    strikes += one.typed;
    slips += one.typed - one.right;
    noticed += one.noticed[0];
    presses += one.noticed[1];
    ms += one.noticed[2];
    for (const kind of MISTAKES) if (kind !== "key") count(kind, one.mistakes[kind]);
    for (const [wanted, typed, times] of one.wrong) {
      count(touching(hand(wanted), hand(typed)) ? "neighbour" : "key", times);
      const swap = swaps.get(wanted + typed);
      if (swap) swap.times += times;
      else swaps.set(wanted + typed, { wanted, typed, times });
    }
  }
  return {
    strikes,
    slips,
    kinds: [...kinds]
      .map(([kind, times]) => ({ kind, times }))
      .toSorted((a, b) => b.times - a.times),
    swaps: [...swaps.values()]
      .filter(({ times }) => times >= rules.swaps)
      .toSorted((a, b) => b.times - a.times),
    ...(noticed >= rules.noticed && {
      noticed: { presses: presses / noticed, ms: ms / noticed },
    }),
  };
}

/** What a mistake takes away, as a rule: finding it, correcting it, going on. */
export interface Cost {
  readonly ms: number;
  /** How many letters the person could have typed instead. */
  readonly letters: number;
}

/** Nothing until there are enough mistakes: a few of them can cost anything. */
export function costOf(numbers: readonly Numbers[]): Cost | undefined {
  let [mistakes, ms, letters] = [0, 0, 0];
  for (const { lost, sort, pace, ...one } of numbers) {
    if (!lost || sort === "paced") continue;
    for (const kind of MISTAKES) mistakes += one.mistakes[kind];
    ms += lost.mistakes[1];
    letters += lost.mistakes[1] / pace;
  }
  if (mistakes < rules.cost || ms <= 0) return undefined;
  return { ms: ms / mistakes, letters: letters / mistakes };
}

/** How the speed changes from the beginning of a text to its end. */
export interface Along {
  readonly runs: number;
  /** Letters a minute, right or not, in each quarter of the texts. */
  readonly speeds: readonly number[];
  /** Only when most texts agree. */
  readonly change?: "slower" | "faster";
}

/** Only from real language: an exercise about new keys gets harder on purpose. */
export function alongOf(numbers: readonly Numbers[]): Along | undefined {
  const some = numbers.filter(({ sort, quarters }) => sort === "text" && quarters.length > 0);
  if (some.length < rules.along.runs) return undefined;
  const speeds = (some[0]?.quarters ?? []).map((_, index) => {
    let [letters, ms] = [0, 0];
    for (const { quarters } of some) {
      letters += quarters[index]?.[0] ?? 0;
      ms += quarters[index]?.[1] ?? 0;
    }
    return (letters * 60_000) / ms;
  });
  const changes = some.map(({ quarters }) => {
    const [[before, first] = [1, 1], [after, last] = [1, 1]] = [quarters[0], quarters.at(-1)];
    return Math.log((after * first) / (before * last));
  });
  const mean = changes.reduce((sum, change) => sum + change, 0) / changes.length;
  const variance =
    changes.reduce((sum, change) => sum + (change - mean) ** 2, 0) / (changes.length - 1);
  const certain = Math.abs(mean) > rules.along.sure * Math.sqrt(variance / changes.length);
  return {
    runs: some.length,
    speeds,
    ...(certain &&
      Math.abs(mean) > rules.along.change && { change: mean < 0 ? "slower" : "faster" }),
  };
}

/** Two keys that touch: in the row above, a key stands between its own column and the next. */
export function touching(
  [a, ...more]: readonly Reach[],
  [b, ...others]: readonly Reach[],
): boolean {
  if (!a || !b || more.length > 0 || others.length > 0) return false;
  const [up, across] = [a.row - b.row, b.lane - a.lane];
  if (up === 0) return Math.abs(across) === 1;
  return Math.abs(up) === 1 && (across === 0 || across === up);
}

/** Characters that ordinary sentences have too few of, each group on its own. They can overlap. */
export const SPECIALS = ["shift", "altGr", "dead", "accents", "digits", "marks"] as const;
export type Special = (typeof SPECIALS)[number];

export interface KeyNumbers {
  /** How often it was met, and how often the first strike was wrong. */
  readonly strikes: number;
  readonly slips: number;
  /** How many times the usual pace it takes. Missing when too few presses have said it. */
  readonly times?: number;
  /** The presses that have said it. */
  readonly timed: number;
  /** Whether the share of slips can be believed. */
  readonly certain: boolean;
}

/** For every group that was met at least once. */
export function specialsOf(
  numbers: readonly Numbers[],
  hand: Hand,
): Partial<Record<Special, KeyNumbers>> {
  return Object.fromEntries(
    grouped(numbers, (character) => {
      const reaches = hand(character);
      const letter = /^\p{L}/u.test(character);
      const digit = /^\p{Nd}/u.test(character);
      const all: Record<Special, boolean> = {
        shift: reaches.some(({ shift }) => shift),
        altGr: reaches.some(({ altGr }) => altGr),
        dead: reaches.length > 1,
        accents: letter && !/^[a-z]$/iu.test(character),
        digits: digit,
        marks: !letter && !digit && !/^\s/u.test(character),
      };
      return SPECIALS.filter((special) => all[special]);
    }),
  );
}

/** The same for each finger that should strike the keys: slips only, `timesOf` has the time. */
export function slipsByFinger(numbers: readonly Numbers[], hand: Hand): Map<number, KeyNumbers> {
  return grouped(numbers, (character) =>
    hand(character)
      .slice(-1)
      .map(({ finger }) => finger),
  );
}

export const slipsByLetter = (numbers: readonly Numbers[]): Map<string, KeyNumbers> =>
  grouped(numbers, (character) => [character]);

function grouped<Group>(
  numbers: readonly Numbers[],
  groupsOf: (character: string) => readonly Group[],
): Map<Group, KeyNumbers> {
  const known = new Map<string, { strikes: number; slips: number; n: number; logs: number }[]>();
  const sums = new Map<Group, { strikes: number; slips: number; n: number; logs: number }>();
  const rowsOf = (character: string) => {
    let rows = known.get(character);
    if (!rows) {
      rows = groupsOf(character).map((group) => {
        let row = sums.get(group);
        if (!row) sums.set(group, (row = { strikes: 0, slips: 0, n: 0, logs: 0 }));
        return row;
      });
      known.set(character, rows);
    }
    return rows;
  };
  for (const { letters, pairs, sort } of numbers) {
    const timed = sort !== "paced";
    for (const [letter, strikes, slips, presses, logs] of letters)
      for (const row of rowsOf(letter)) {
        row.strikes += strikes;
        row.slips += slips;
        if (!timed) continue;
        row.n += presses;
        row.logs += logs;
      }
    if (!timed) continue;
    for (const [, letter, presses, logs] of pairs)
      for (const row of rowsOf(letter)) {
        row.n += presses;
        row.logs += logs;
      }
  }
  return new Map(
    [...sums].map(([group, { strikes, slips, n, logs }]) => [
      group,
      {
        strikes,
        slips,
        timed: n,
        certain: strikes >= rules.letter.strikes,
        ...(n >= rules.letter.presses && { times: Math.exp(logs / n) }),
      },
    ]),
  );
}

export interface Rhythm {
  /** One press in ten, inside words, takes more than this many times the usual one. */
  readonly spread: number;
  /** Milliseconds that a key stays down. It says nothing about how good somebody is. */
  readonly down: number;
  /** Share of presses that start before the last key is up. Missing for whoever is still slow. */
  readonly overlap?: number;
}

/** Only from clocks that are fine enough, and nothing until there are enough presses. */
export function rhythmOf(numbers: readonly Numbers[]): Rhythm | undefined {
  let [presses, overlapping, down, squares, free, kept, time] = [0, 0, 0, 0, 0, 0, 0];
  for (const { touch, spread, sort, ...run } of numbers) {
    if (!touch || spread[0] < 2 || sort === "paced") continue;
    presses += touch[0];
    overlapping += touch[1];
    down += touch[2];
    squares += spread[2] - spread[1] ** 2 / spread[0];
    free += spread[0] - 1;
    kept += run.kept;
    time += run.time;
  }
  if (free < rules.rhythmFrom || presses < rules.rhythmFrom) return undefined;
  const words = (kept * 60_000) / time / LETTERS_IN_A_WORD;
  return {
    // 1.28 standard deviations leave a tenth above them. They add up, a tenth does not. Presses that
    // are all alike leave only what rounding took from them: it can be less than nothing.
    spread: Math.exp(1.2816 * Math.sqrt(Math.max(0, squares) / free)),
    down: down / presses,
    ...(words >= rules.overlapFrom && { overlap: overlapping / presses }),
  };
}
