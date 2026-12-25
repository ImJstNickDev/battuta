/** Groups of letters that are no words, for when no word can be written yet. */
import { chordsFor, fingerOf, REST, sideOf } from "./layouts";
import { type Dice, forever, pick, shuffled } from "./random";
import type { Layout } from "./types";

export type HandOf = (character: string) => "left" | "right";

const known = new WeakMap<Layout, Map<string, number>>();

/** The finger that ends the typing of a character. Under 5, it is of the left hand. */
export function fingersOn(layout: Layout): (character: string) => number {
  const fingers = known.get(layout) ?? new Map<string, number>();
  known.set(layout, fingers);
  return (character) => {
    let finger = fingers.get(character);
    if (finger === undefined) {
      const chord = chordsFor(layout, character).at(-1);
      finger = chord ? fingerOf(layout, chord.code) : 4;
      fingers.set(character, finger);
    }
    return finger;
  };
}

/** The hands take turns, and whoever has one goes from side to side. */
export const handsOn =
  (layout: Layout): HandOf =>
  (character) => {
    const chord = chordsFor(layout, character).at(-1);
    return chord ? sideOf(chord.code) : "left";
  };

/** The letters under the fingers when they do nothing. */
export const resting = (layout: Layout, letters: readonly string[]): string[] =>
  letters.filter((letter) => REST.includes(chordsFor(layout, letter).at(-1)?.code ?? ""));

export function oneHanded(word: string, handOf: HandOf): boolean {
  const hand = handOf(word.charAt(0));
  return Array.from(word).every((letter) => handOf(letter) === hand);
}

/** A word in which the hands take turns at most of the letters. */
export function inTurns(word: string, handOf: HandOf): boolean {
  const hands = Array.from(word, handOf);
  const turns = hands.filter((hand, index) => index > 0 && hand !== hands[index - 1]).length;
  return turns >= 0.6 * (hands.length - 1);
}

/** Pairs of groups that answer each other, of two keys, or of three. */
const FIGURES: readonly (readonly [string, string])[] = [
  ["ab", "ba"],
  ["aba", "bab"],
  ["aab", "bba"],
  ["abb", "baa"],
  ["abab", "baba"],
  ["abba", "baab"],
  ["aabb", "bbaa"],
  ["ababa", "babab"],
  ["aabba", "bbaab"],
  ["abc", "cba"],
  ["acb", "bca"],
  ["abca", "acba"],
  ["abcb", "bcba"],
];

const fill = (figure: string, keys: Readonly<Record<string, string>>) =>
  Array.from(figure, (place) => keys[place] ?? "").join("");

/**
 * Groups of a few keys only, in figures that come back: `fj jf fj jf aab`. Every key has its
 * turn, and the two hands answer each other whenever the keys allow it.
 */
export function* rhythm(
  dice: Dice,
  keys: readonly string[],
  handOf: HandOf,
  size?: number,
): Generator<string> {
  if (keys.length === 1) {
    const key = keys[0] ?? "";
    for (const length of forever(dice, size ? [size] : [2, 3, 4, 5])) yield key.repeat(length);
    return;
  }
  const figures = FIGURES.filter(
    ([figure]) => (!size || figure.length === size) && (keys.length > 2 || !figure.includes("c")),
  );
  const turns = forever(dice, figures);
  for (const a of forever(dice, keys)) {
    const others = keys.filter((key) => key !== a);
    const across = others.filter((key) => handOf(key) !== handOf(a));
    const b = pick(dice, across.length > 0 ? across : others) ?? a;
    const c =
      pick(
        dice,
        others.filter((key) => key !== b),
      ) ?? b;
    const [one, two] = turns.next().value ?? ["ab", "ba"];
    const phrase = [fill(one, { a, b, c }), fill(two, { a, b, c })];
    yield* phrase;
    // Two keys have few figures: said twice, they would soon fill a line that was there before.
    if (dice() < 0.5) yield* phrase;
  }
}

/** The new keys among the old ones, at least one letter in three. */
export function* blend(
  dice: Dice,
  fresh: readonly string[],
  old: readonly string[],
  handOf: HandOf,
): Generator<string> {
  if (old.length === 0) {
    yield* rhythm(dice, fresh, handOf);
    return;
  }
  const figures = forever(dice, ["non", "ono", "onoo", "oon", "noo", "nono", "onno", "noon"]);
  for (const key of forever(dice, fresh)) {
    const across = old.filter((letter) => handOf(letter) !== handOf(key));
    const letters = shuffled(dice, across.length > 1 && dice() < 0.7 ? across : old);
    let turn = 0;
    yield Array.from(figures.next().value ?? "nono", (place) =>
      place === "n" ? key : (letters[turn++ % letters.length] ?? ""),
    ).join("");
  }
}

/** Where a mark stands: `n` is the mark, `o` another character. The others end a word: `as?`. */
const PLACES: Readonly<Record<string, readonly string[]>> = {
  "'": ["ono", "onoo", "oono"],
  "-": ["ono", "onoo", "oono"],
  "/": ["ono", "oonoo"],
  '"': ["noon", "nooon", "non"],
  "(": ["(oo)", "(ooo)", "(o)"],
  ")": ["(oo)", "(ooo)", "(o)"],
  $: ["noo", "no"],
};

/** Marks where a text has them, because nobody types `''''` or `)((`: `d's`, `(fa)`, `$47`. */
export function* placed(
  dice: Dice,
  marks: readonly string[],
  old: readonly string[],
): Generator<string> {
  // The time is `4:30`, and a sentence has its colon after a word.
  const between = marks.includes("/");
  const figures = new Map(
    marks.map((mark) => [
      mark,
      forever(dice, PLACES[mark === ":" && between ? "/" : mark] ?? ["on", "oon", "ooon"]),
    ]),
  );
  const others = forever(dice, old);
  for (const mark of forever(dice, marks)) {
    const figure = figures.get(mark)?.next().value ?? "on";
    yield Array.from(figure, (place) => {
      if (place === "n") return mark;
      return place === "o" ? (others.next().value ?? "") : place;
    }).join("");
  }
}

/** A few letters of any kind, when even the figures are over. */
export const scramble = (dice: Dice, keys: readonly string[], size: number): string =>
  Array.from({ length: size }, () => pick(dice, keys) ?? "").join("");

/**
 * The movements inside real words: rolls, when the fingers of one hand come one after the other,
 * and alternations, when the hands take turns. The most frequent first.
 */
export function movementsIn(
  words: readonly string[],
  fingerOn: (character: string) => number,
): readonly string[] {
  const counts = new Map<string, number>();
  for (const word of words) {
    for (let start = 0; start + 3 <= word.length; start++) {
      for (const size of [3, 4]) {
        const group = word.slice(start, start + size);
        if (group.length === size && isMovement(group, fingerOn))
          counts.set(group, (counts.get(group) ?? 0) + 1);
      }
    }
  }
  return [...counts].toSorted(([, a], [, b]) => b - a).map(([group]) => group);
}

function isMovement(group: string, fingerOn: (character: string) => number): boolean {
  const fingers = Array.from(group, fingerOn);
  const steps = fingers.slice(1).map((finger, index) => finger - (fingers[index] ?? 0));
  const left = fingers.map((finger) => finger < 5);
  const oneHand = left.every((side) => side === left[0]);
  return oneHand
    ? steps.every((step) => step > 0) || steps.every((step) => step < 0)
    : left.every((side, index) => index === 0 || side !== left[index - 1]);
}
