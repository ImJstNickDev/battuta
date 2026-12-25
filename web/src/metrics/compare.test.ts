import { expect, it } from "vitest";
import { type Random, randomFrom } from "../engine/typist";
import { addDays } from "../game/calendar";
import { isLeft } from "../learn/turns";
import { comparisonOf } from "./compare";
import { italian } from "./fixtures";
import type { Numbers } from "./run";

const bell = (random: Random) =>
  Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

const LETTERS = Array.from("aeiolnrstcdmp");
const PAIRS = LETTERS.flatMap((one) => LETTERS.map((other) => one + other));
const turnOf = (day: string) => Number(day.slice(5, 7));

const sum = (some: readonly number[]) => some.reduce((total, one) => total + one, 0);

/** One turn of somebody, as `numbersOf` would say it: `own` is the logarithm of each pair. */
function turn(random: Random, month: number, own: ReadonlyMap<string, number>): Numbers {
  const logs = PAIRS.map((pair) => {
    const presses = isLeft(pair, month) ? 25 : 60;
    return Array.from({ length: presses }, () => (own.get(pair) ?? 0) + 0.38 * bell(random));
  });
  const all = logs.flat();
  return {
    version: 2,
    id: String(month),
    at: month,
    day: addDays(`2026-${String(month).padStart(2, "0")}-01`, 3),
    layout: "it-linux",
    sort: "practice",
    pace: 200,
    pairs: PAIRS.map((pair, at) => {
      const [first = "", second = ""] = pair;
      return [first, second, logs[at]?.length ?? 0, sum(logs[at] ?? [])];
    }),
    words: [],
    spread: [all.length, sum(all), sum(all.map((one) => one ** 2))],
    // What nothing here looks at.
    typed: 0,
    right: 0,
    kept: 0,
    pressed: 0,
    time: 0,
    quarters: [],
    wrong: [],
    letters: [],
    noticed: [0, 0, 0],
    mistakes: { key: 0, skipped: 0, added: 0, doubled: 0, swapped: 0, capital: 0 },
  };
}

/** Eight turns: a slow pair gains `trained` with exercises, and `left` without. */
function eight(seed: number, trained: number, left: number) {
  const random = randomFrom(seed);
  const own = new Map(PAIRS.map((pair) => [pair, random() < 0.15 ? 0.45 : 0.1 * bell(random)]));
  const numbers = [turn(random, 1, own)];
  for (let month = 2; month <= 8; month++) {
    for (const [pair, slow] of own)
      if (slow > 0.2) own.set(pair, slow - (isLeft(pair, month) ? left : trained));
    numbers.push(turn(random, month, own));
  }
  return comparisonOf(numbers, italian, turnOf, isLeft);
}

const seeds = Array.from({ length: 40 }, (_, seed) => seed);
const share = (found: readonly boolean[]) => found.filter(Boolean).length / found.length;

it("sees that exercises work", () => {
  const found = seeds.map((seed) => eight(seed, 0.1, 0.02));
  expect(share(found.map(({ works }) => works))).toBeGreaterThan(0.8);
});

it("does not say so when all the pairs gain as much, though some are typed more", () => {
  const found = seeds.map((seed) => eight(seed, 0.05, 0.05));
  expect(share(found.map(({ works }) => works))).toBeLessThan(0.12);
  const apart = sum(found.map(({ trained, left }) => trained - left)) / found.length;
  expect(Math.abs(apart)).toBeLessThan(0.01);
});

it("says how many pairs are missing", () => {
  expect(comparisonOf([], italian, turnOf, isLeft)).toMatchObject({ missing: 20, works: false });
});
