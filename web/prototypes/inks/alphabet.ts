/** Draws a learner's alphabet: how wide, how heavy and how tall each letter is. */
import { ALPHABET, type Learner, type Letter } from "../data/learner";
import anybody from "./anybody.json" with { type: "json" };

export interface Slot {
  readonly character: string;
  /** Share of the type size that the letter takes on the line: its time. */
  readonly width: number;
  /** How far the learner can count on it. */
  readonly weight: number;
  readonly letter: Letter | undefined;
}

export interface Block {
  /** Type size in pixels: the learner's general speed. */
  readonly size: number;
  readonly rows: readonly (readonly Slot[])[];
}

/** Limits of the typeface, as shares of the type size. */
const NARROWEST = 0.25;
const WIDEST = 1;

/** A letter never typed is thin, and wider than any average letter. */
const UNKNOWN = { width: 1.4, weight: 200 };

export type Face = "inconsolata" | "anybody";

/** Line height by typeface, and what hangs below the last line. */
export const LINE: Record<Face, number> = { inconsolata: 0.94, anybody: 1.04 };
const OVERHANG = 0.08;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * One scale for a whole life: 112 px at 40 keystrokes per minute and 230 px at
 * 400, on a line of 1,168 px.
 */
const sizeAt = (speed: number, lineWidth: number, perRow: number) =>
  (112 + 118 * Math.log10(clamp(speed, 40, 400) / 40)) * (lineWidth / 1168) * (13 / perRow);

/** From 450 for a shaky letter to 850 for one that never fails. */
const weightOf = ({ sure }: Letter) => Math.round(450 + 400 * clamp((sure - 0.8) / 0.17, 0, 1));

/** Widths that follow the times and fill the line exactly. */
function fill(relative: readonly number[], total: number): number[] {
  const widths = (scale: number) =>
    relative.map((width) => clamp(width * scale, NARROWEST, WIDEST));
  let low = 0;
  let high = 4;
  for (let step = 0; step < 40; step++) {
    const middle = (low + high) / 2;
    const sum = widths(middle).reduce((all, width) => all + width, 0);
    if (sum > total) high = middle;
    else low = middle;
  }
  return widths(low);
}

export function compose(learner: Learner, face: Face, lineWidth: number, height: number): Block {
  const rowLengths = lineWidth < 700 ? [7, 6, 7, 6] : [13, 13];
  const perRow = ALPHABET.length / rowLengths.length;
  const size = Math.min(
    sizeAt(learner.speed, lineWidth, perRow),
    height / (rowLengths.length * LINE[face] + OVERHANG),
  );
  let start = 0;
  const rows = rowLengths.map((length) => {
    const row = ALPHABET.slice(start, start + length);
    start += length;
    const letters = row.map((character) => learner.letters.get(character));
    const widths = fill(
      letters.map((letter) => (letter ? letter.time / learner.pace : UNKNOWN.width)),
      lineWidth / size,
    );
    return row.map((character, index) => {
      const letter = letters[index];
      return {
        character,
        width: widths[index] ?? NARROWEST,
        weight: letter ? weightOf(letter) : UNKNOWN.weight,
        letter,
      };
    });
  });
  return { size, rows };
}

/** Letters fill their slot a little more than the typeface would, so the block is dense. */
const FILLING = 1.1;

const ADVANCES: Record<string, Record<string, number[]>> = anybody.advances;

/** Between two known points, a straight line. */
function between(xs: readonly number[], ys: readonly number[], x: number): number {
  const after = xs.findIndex((value) => value >= x);
  if (after === 0) return ys[0] ?? 0;
  if (after === -1) return ys.at(-1) ?? 0;
  const [x0 = 0, x1 = 1, y0 = 0, y1 = 0] = [xs[after - 1], xs[after], ys[after - 1], ys[after]];
  return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
}

/**
 * The `font-stretch` that makes a letter as wide as its slot.
 *
 * In Inconsolata every letter has the same width, so the slot says it all. In
 * Anybody each letter has its own, and "i" and "l" stop long before a wide slot.
 */
export function stretchOf({ character, width, weight }: Slot, face: Face, filling = FILLING) {
  if (face === "inconsolata") return Math.min(200, width * filling * 200);
  const byWeight = ADVANCES[character];
  if (!byWeight) return 100;
  const advances = anybody.widths.map((_, step) =>
    between(
      anybody.weights,
      anybody.weights.map((value) => byWeight[value]?.[step] ?? 0),
      weight,
    ),
  );
  return between(advances, anybody.widths, width * 0.95);
}

/** The name of the app in the learner's own letters. */
export function wordmark(learner: Learner): Slot[] {
  const average = 1168 / (13 * sizeAt(learner.speed, 1168, 13));
  return Array.from("battuta", (character) => {
    const letter = learner.letters.get(character);
    const width = average * (letter ? letter.time / learner.pace : UNKNOWN.width / 1.2);
    return {
      character,
      width: clamp(width, NARROWEST, WIDEST),
      weight: letter ? weightOf(letter) : UNKNOWN.weight,
      letter,
    };
  });
}
