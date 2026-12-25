import { expect, it } from "vitest";
import { addDays } from "../game/calendar";
import { diceOf, shuffled } from "./random";
import { beginningOf, isLeft, lastDayOf, turnOf } from "./turns";

const letters = Array.from("abcdefghilmnopqrstuvzàèìòù");
const PAIRS = letters.flatMap((first) => letters.map((second) => first + second));

/** How many are left without exercises. */
const out = (pairs: readonly string[]) => pairs.filter((pair) => isLeft(pair, 0)).length;

it("lasts two weeks, from a Monday", () => {
  const turn = turnOf("2026-12-25");
  const first = beginningOf(turn);
  expect(new Date(first).getUTCDay()).toBe(1);
  expect(turnOf(addDays(first, -1))).toBe(turn - 1);
  expect(lastDayOf(turn)).toBe(addDays(first, 13));
  expect(turnOf(lastDayOf(turn))).toBe(turn);
  expect(turnOf(addDays(first, 14))).toBe(turn + 1);
});

it("changes places at every turn", () => {
  expect(PAIRS.every((pair) => isLeft(pair, 7) !== isLeft(pair, 8))).toBe(true);
});

it("divides any few pairs about evenly, also those of one letter", () => {
  const dice = diceOf("few");
  const tries = Array.from({ length: 400 }, () => out(shuffled(dice, PAIRS).slice(0, 8)));
  expect(tries.reduce((sum, one) => sum + one, 0) / tries.length).toBeCloseTo(4, 0);
  // Nearly nobody has all of their slow pairs on one side.
  expect(tries.filter((one) => one === 0 || one === 8).length).toBeLessThan(12);
  for (const letter of letters) {
    const share = out(PAIRS.filter((pair) => pair.includes(letter))) / (2 * letters.length - 1);
    expect(share, letter).toBeGreaterThan(0.25);
    expect(share, letter).toBeLessThan(0.75);
  }
});
