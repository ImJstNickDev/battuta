/** One page typed from start to end, and what can be read in it. */
import { characters } from "../../src/engine/typing";
import { ALPHABET, type Learner, type Letter } from "./learner";

export interface Stroke {
  /** Time of the key press, in milliseconds. */
  readonly at: number;
  /** Position in the text. */
  readonly index: number;
  /** Missing when the key was Backspace. */
  readonly typed?: string;
}

export interface Run {
  readonly lines: readonly string[];
  readonly strokes: readonly Stroke[];
}

export interface Line {
  readonly text: string;
  /** Position of the first character in the whole text. */
  readonly start: number;
  /** Time each character took, mistakes and corrections included. */
  readonly times: readonly number[];
  readonly seconds: number;
}

export interface Report {
  readonly keystrokes: number;
  readonly seconds: number;
  readonly speed: number;
  /** Right at the first strike, out of 100. */
  readonly accuracy: number;
  /** Median time between two right keys, in milliseconds. */
  readonly pace: number;
  /** Where the time of an average minute goes, in seconds. They add up to 60. */
  readonly minute: Readonly<Record<"flowing" | "slow" | "pauses" | "corrections", number>>;
  readonly lines: readonly Line[];
  readonly costliest: { readonly pair: string; readonly time: number } | undefined;
  /** Average time of the second letter of each pair, in milliseconds. */
  readonly pairs: ReadonlyMap<string, number>;
  /** Positions typed wrong at least once, and whether they ended up right. */
  readonly slips: ReadonlyMap<number, { readonly typed: string; readonly corrected: boolean }>;
  readonly letters: ReadonlyMap<string, Letter>;
}

/** The characters of a page: lines are joined by the space that ends each of them. */
export const cellsOf = (lines: readonly string[]) => characters(lines.join(" "));

/** Positions of the waits that are worth a number: the longest five of the page. */
export function longWaits({ lines, pace }: Report): ReadonlySet<number> {
  return new Set(
    lines
      .flatMap(({ start, times }) =>
        times.map((time, index) => ({ time, position: start + index })),
      )
      // Nothing came before the very first key: there is no time to show.
      .filter(({ time, position }) => position > 0 && time > Math.max(500, 3 * pace))
      .toSorted((a, b) => b.time - a.time)
      .slice(0, 5)
      .map(({ position }) => position),
  );
}

/** Share of right strikes to expect. A few say little, so everybody starts from the middle. */
const expected = (right: number, all: number) => (right + 8.85) / (all + 10);

function median(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

const average = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);

const LETTER = /\p{L}/u;

export function read({ lines, strokes }: Run): Report {
  const cells = cellsOf(lines);
  const origin = strokes[0]?.at ?? 0;
  const times = cells.map(() => 0);
  const slips = new Map<number, { typed: string; corrected: boolean }>();
  // Intervals that ended in a right key at the first try, by position.
  const clean = new Map<number, number>();
  let correcting = 0;

  strokes.forEach((stroke, order) => {
    const { at, index, typed } = stroke;
    const before = strokes[order - 1];
    const interval = before ? at - before.at : 0;
    times[index] = (times[index] ?? 0) + interval;
    const right = typed === cells[index];
    const slip = slips.get(index);
    if (typed !== undefined && !right && !slip) slips.set(index, { typed, corrected: false });
    if (slip) slip.corrected = right;
    const retyped = before !== undefined && before.typed === undefined;
    if (!right || slip || retyped) correcting += interval;
    else if (before) clean.set(index, interval);
  });

  const pace = median([...clean.values()]);
  let slow = 0;
  let pauses = 0;
  const pairs = new Map<string, number[]>();
  const byLetter = new Map<string, number[]>();
  for (const [index, interval] of clean) {
    const extra = interval - pace;
    if (interval > Math.max(3 * pace, 800)) pauses += extra;
    else if (interval > 1.4 * pace) slow += extra;
    const cell = cells[index]?.toLowerCase() ?? "";
    const previous = cells[index - 1]?.toLowerCase() ?? "";
    // Beginnings of words also carry the time to read them.
    if (!LETTER.test(cell) || !LETTER.test(previous)) continue;
    pairs.set(previous + cell, [...(pairs.get(previous + cell) ?? []), interval]);
    byLetter.set(cell, [...(byLetter.get(cell) ?? []), interval]);
  }

  const total = ((strokes.at(-1)?.at ?? 0) - origin) / 1000;
  const share = 60 / Math.max(1, total * 1000);
  const minute = { corrections: correcting * share, slow: slow * share, pauses: pauses * share };

  const [costliest] = [...pairs]
    // Once may be chance.
    .filter(([, all]) => all.length > 1)
    .map(([pair, all]) => ({ pair, time: average(all), cost: all.length * (average(all) - pace) }))
    .toSorted((a, b) => b.cost - a.cost);

  let start = 0;
  const report: Line[] = lines.map((text) => {
    const length = characters(text).length;
    const line = { text, start, times: times.slice(start, start + length) };
    start += length + 1;
    return { ...line, seconds: line.times.reduce((sum, time) => sum + time, 0) / 1000 };
  });

  const letters = new Map<string, Letter>();
  const count = cells.filter((cell) => LETTER.test(cell)).length;
  for (const character of ALPHABET) {
    const places = cells.flatMap((cell, index) =>
      cell.toLowerCase() === character ? [index] : [],
    );
    if (places.length === 0) continue;
    const all = byLetter.get(character);
    const right = places.filter((index) => !slips.has(index)).length;
    const instead = places.map((index) => slips.get(index)?.typed).find(Boolean);
    letters.set(character, {
      character,
      // Here too, a few strikes lean on the general pace.
      ...(all && {
        time: (all.reduce((sum, time) => sum + time, 0) + 3 * pace) / (all.length + 3),
      }),
      sure: expected(right, places.length),
      share: (100 * places.length) / count,
      ...(instead && { instead }),
    });
  }

  return {
    keystrokes: cells.length,
    seconds: total,
    speed: cells.length / Math.max(total / 60, 1 / 60),
    // Rounded down: 100 is only for a page without mistakes.
    accuracy: Math.floor(100 * (1 - slips.size / Math.max(1, cells.length))),
    pace,
    minute: { flowing: 60 - minute.corrections - minute.slow - minute.pauses, ...minute },
    lines: report,
    costliest,
    pairs: new Map([...pairs].map(([pair, all]) => [pair, average(all)])),
    slips,
    letters,
  };
}

/** The same numbers every time: a page must not change when it is opened again. */
function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Types a page the way a learner would, for those who only want to look at the results. */
export function simulate(lines: readonly string[], learner: Learner): Run {
  const random = dice(41);
  const cells = cellsOf(lines);
  const strokes: Stroke[] = [];
  let at = 0;
  const wait = (time: number) => {
    // Most intervals are close to the typical one, a few are much longer.
    at += time * Math.exp(0.24 * (random() + random() + random() - 1.5) * 2);
  };
  const time = (index: number) => {
    const cell = cells[index]?.toLowerCase() ?? " ";
    const beginning = cells[index - 1] === " " ? 1.35 : 1;
    const known = learner.pairs.get((cells[index - 1] ?? "") + cell) ?? learner.letters.get(cell);
    return (known?.time ?? learner.pace * (cell === " " ? 0.8 : 1.3)) * beginning;
  };
  for (let index = 0; index < cells.length; index++) {
    const cell = cells[index] ?? "";
    if (index > 0) wait(time(index));
    if (cells[index - 1] === " " && random() < 0.06) at += learner.pace * (4 + 4 * random());
    const letter = learner.letters.get(cell);
    if (letter?.instead && random() > letter.sure + 0.02) {
      strokes.push({ at, index, typed: letter.instead });
      wait(learner.pace * 1.5);
      strokes.push({ at, index });
      wait(learner.pace * 1.2);
    }
    strokes.push({ at, index, typed: cell });
  }
  return { lines, strokes };
}
