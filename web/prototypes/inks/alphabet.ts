/** Draws a learner's alphabet: how wide and how heavy each letter is. */
import { ALPHABET, type Learner, type Letter } from "../data/learner";
import { ASCENDER, draw, HEIGHT, SIDE } from "./letters";

/** All widths and weights are thousandths of the type size, as in `letters.ts`. */
interface Part {
  readonly character: string;
  /** The time it takes. */
  readonly width: number;
}

/** One place in the alphabet: a letter, or a pair that is trained like one. */
export interface Slot {
  readonly name: string;
  readonly parts: readonly Part[];
  readonly width: number;
  /** How far the learner can count on it. */
  readonly weight: number;
  readonly letter: Letter | undefined;
  /** In today's session: never typed before, or to be typed again. */
  readonly today: "new" | "again" | undefined;
}

export interface Block {
  /** Type size in pixels. */
  readonly size: number;
  readonly rows: readonly (readonly Slot[])[];
}

/** A letter that takes the average time has the width at which it looks best. */
const NATURAL = 500;
/** Narrower than this, a letter could not be as heavy as it deserves. */
const NARROWEST = 320;
const WIDEST = 1150;
/** For a letter that often fails, and for one that never does. */
const [LIGHTEST, HEAVIEST] = [30, 100];
/** Never typed: a hairline as wide as the average, so nobody reads it as slow. */
const HAIRLINE = 12;

/** White between two rows. A block of ink takes some of it, above and below. */
export const GAP = 80;
/** White on the sides of a letter that stands on a block of ink. */
const PADDING = 45;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const sum = (values: readonly number[]) => values.reduce((all, value) => all + value, 0);

const weightOf = (letter: Letter | undefined) =>
  letter ? LIGHTEST + (HEAVIEST - LIGHTEST) * clamp((letter.sure - 0.8) / 0.17, 0, 1) : HAIRLINE;

/** The time of a letter next to the average. Unknown, it counts as the average. */
const shareOf = (letter: Letter | undefined, pace: number) => (letter?.time ?? pace) / pace;

/** Without a height the page scrolls: the letters are larger and take twice the rows. */
export function compose(learner: Learner, lineWidth: number, height?: number): Block {
  const { before, letters, pace, pairs, speed, today } = learner;
  const names = ALPHABET.flatMap((character) => [
    character,
    ...[...pairs.keys()].filter((pair) => pair.startsWith(character)),
  ]);
  const rowCount = height === undefined ? 4 : 2;
  const size = Math.min(
    lineWidth / ((NATURAL / 1000) * (ALPHABET.length / rowCount)),
    (height ?? Infinity) / ((rowCount * (HEIGHT + GAP)) / 1000),
  );

  // Rows break by number of letters, so that a letter stays in its row as it changes.
  const perRow = names.join("").length / rowCount;
  const rows: string[][] = Array.from({ length: rowCount }, () => []);
  let placed = 0;
  for (const name of names) {
    rows[Math.floor(placed / perRow)]?.push(name);
    placed += name.length;
  }

  const times = (name: string) =>
    Array.from(name, (character, index) =>
      shareOf(index > 0 ? pairs.get(name) : letters.get(character), pace),
    );
  // One scale for every row: two letters can be compared wherever they are.
  const widths = (scale: number) =>
    rows.map((row) =>
      row.map((name) => times(name).map((share) => clamp(share * scale, NARROWEST, WIDEST))),
    );
  const room = (lineWidth / size) * 1000 + 2 * SIDE;
  let [low, high] = [0, 4000];
  for (let step = 0; step < 40; step++) {
    const middle = (low + high) / 2;
    if (widths(middle).some((row) => sum(row.flat()) > room)) high = middle;
    else low = middle;
  }

  // The rows filled the line at the speed of some weeks ago: what is left is time gained.
  const fitted = widths(low * (before ? before.speed / speed : 1));
  return {
    size,
    rows: rows.map((row, line) =>
      row.map((name, place) => {
        const own = fitted[line]?.[place] ?? [];
        const letter = name.length > 1 ? pairs.get(name) : letters.get(name);
        return {
          name,
          parts: Array.from(name, (character, index) => ({ character, width: own[index] ?? 0 })),
          width: sum(own),
          weight: weightOf(letter),
          letter,
          today: today.includes(name) ? (letter ? "again" : "new") : undefined,
        };
      }),
    ),
  };
}

/** The outlines of a slot, each with its place inside it. */
export function outlines({ parts, width, weight, today }: Slot) {
  const padding = today ? PADDING : 0;
  const share = (width - 2 * padding) / width;
  let x = padding;
  return parts.map(({ character, width: whole }) => {
    const own = whole * share;
    const outline = {
      character,
      x,
      width: own,
      d: draw(character, own, today === "new" ? 60 : weight),
    };
    x += own;
    return outline;
  });
}

/** Where the longest row ends, and the height of its base line. In pixels. */
export function longest({ rows, size }: Block): { end: number; base: number } {
  const ends = rows.map((row) => sum(row.map(({ width }) => width)));
  const end = Math.max(0, ...ends);
  const above = ends.indexOf(end) * (HEIGHT + GAP) + ASCENDER;
  return { end: (end * size) / 1000, base: (above * size) / 1000 };
}

/** The way from one drawing to the next. New places in the alphabet appear at once. */
export function blend(from: Block, to: Block): (share: number) => Block {
  const old = new Map(from.rows.flat().map((slot) => [slot.name, slot]));
  return (share) => {
    if (share === 1) return to;
    const mix = (a: number, b: number) => a + (b - a) * share;
    const rows = to.rows.map((row) =>
      row.map((slot) => {
        const before = old.get(slot.name) ?? slot;
        const parts = slot.parts.map((part, index) => ({
          ...part,
          width: mix(before.parts[index]?.width ?? part.width, part.width),
        }));
        return {
          ...slot,
          parts,
          width: sum(parts.map((part) => part.width)),
          weight: mix(before.weight, slot.weight),
        };
      }),
    );
    return { size: to.size, rows };
  };
}

/** The name of the app in the learner's own letters, always of the same length. */
export function wordmark({ letters, pace }: Learner): { x: number; d: string }[] {
  const own = Array.from("battuta", (character) => letters.get(character));
  const times = own.map((letter) => clamp(shareOf(letter, pace), 0.6, 2));
  const scale = WORDMARK_WIDTH / sum(times);
  let x = 0;
  return Array.from("battuta", (character, index) => {
    const width = (times[index] ?? 1) * scale;
    // At this size a hairline would break up.
    const outline = { x, d: draw(character, width, Math.max(58, weightOf(own[index]))) };
    x += width;
    return outline;
  });
}

export const WORDMARK_WIDTH = 7 * 440;
