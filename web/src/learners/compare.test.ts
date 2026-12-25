/**
 * Months of somebody for whom exercises do nothing, and of somebody whom they help. `LIVES=40` lets
 * that many of each live half a year, some seconds for each, and prints the table of docs/research/metrics.md.
 */
import { env } from "node:process";
import { expect, it } from "vitest";
import { loadCourse, loadLayout } from "../learn/content";
import { handOn, wholeIn } from "../learn/measure";
import * as turns from "../learn/turns";
import { type Comparison, comparisonOf } from "../metrics/compare";
import { live, type Person } from "./learner";
import { HELPED } from "./people";

const LIVES = Number(env["LIVES"] ?? 0);

const { cured: _cured, ...same } = HELPED;
const nobody: Person = { ...same, minutes: Array.from({ length: 7 }, () => 15) };
const beginner: Person = { ...nobody, start: 8, best: 48, half: 41, knows: false, skips: false };
/** A hundred strikes in exercises halve what a slow pair costs, and two weeks bring half back. */
const helped: Person = { ...nobody, cured: { strikes: 100, days: 14 } };

/** What the page says on the first day of every turn. */
async function saidTo(person: Person, days: number, seed: number) {
  const life = await live(person, days, seed);
  const hand = handOn(await loadLayout(person.keyboard));
  const isWhole = wholeIn(await loadCourse(person.language));
  const whole = new Set(life.runs.filter(isWhole).map(({ id }) => id));
  const say = (today: string) =>
    comparisonOf(life.numbers, ({ id }) => whole.has(id), hand, turns, today);
  const first = turns.turnOf(life.runs[0]?.day ?? "");
  return Array.from({ length: Math.floor(days / 14) }, (_, index) =>
    say(turns.beginningOf(first + 1 + index)),
  );
}

it.skipIf(LIVES > 0)("says nothing to whom exercises do not help", async () => {
  const all = await saidTo(nobody, 126, 1);
  expect(all.every((one) => one === undefined)).toBe(true);
});

it.skipIf(LIVES > 0)("says how much they help, after several turns", async () => {
  const all = await saidTo(HELPED, 112, 2);
  // Four turns, and the one before the first.
  expect(all.slice(0, 4).every((one) => one === undefined)).toBe(true);
  const { trained = 0, left = 0 } = all.at(-1) ?? {};
  expect(trained).toBeGreaterThan(left + 0.03);
});

const PEOPLE = { nobody, beginner, helped };

it.runIf(LIVES > 0).each(Object.entries(PEOPLE))(
  "many lives of %s",
  async (name, person) => {
    const lives: (readonly (Comparison | undefined)[])[] = [];
    for (let seed = 1; seed <= LIVES; seed++) lives.push(await saidTo(person, 182, seed));
    const told = (turn: number) => lives.filter((all) => all.slice(0, turn).some(Boolean)).length;
    const wrong = lives.filter((all) => all.some((one) => one && one.trained <= one.left));
    console.log(name, { four: told(8), six: told(13), wrong: wrong.length, of: LIVES });
  },
  3_600_000,
);
