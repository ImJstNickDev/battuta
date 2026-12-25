import { env } from "node:process";
import { expect, it } from "vitest";
import { below, pick, type Random, randomFrom } from "../engine/typist";
import type { Manner } from "../model";
import { type Advice, adviceOf } from "./advice";
import { italian, someSentences } from "./fixtures";
import { anybody, type Person, practice, slowerAt } from "./people";
import { type Numbers, numbersOf } from "./run";
import { recentOf } from "./times";

/**
 * Simulated weeks for each kind of person. The percentages of docs/research/metrics.md come from
 * `WEEKS=300 pnpm --filter @battuta/web test src/metrics/advice.test.ts`.
 */
const WEEKS = Number(env["WEEKS"] ?? 12);

/** Among the common ones, so that a week has enough of them. */
const PAIRS = ["er", "re", "on", "an", "co", "to", "ti", "la", "te", "in", "ra", "no"];
const LETTERS = ["c", "m", "d", "u", "g", "p", "v"];

const numeric = (random: Random) =>
  `Il ${1 + below(random, 28)} marzo ${1500 + below(random, 500)} costava ${below(random, 99)} lire.`;

interface Case {
  readonly name: string;
  readonly weak: (person: Person, random: Random) => Person;
  readonly right: (advice: Advice | undefined, person: Person) => boolean;
  /** How often the diagnosis has to be right. */
  readonly often: number;
  readonly numbers?: boolean;
}

/** The pairs that were made slow: nobody else has one beyond 1.3. */
const slowOf = ({ own }: Person) => [...own].filter(([, times]) => times > 1.5).map(([on]) => on);
const says =
  (what: Advice["what"]) =>
  (advice: Advice | undefined): boolean =>
    advice?.what === what;

const CASES: readonly Case[] = [
  { name: "nothing", weak: (one) => one, right: (advice) => advice === undefined, often: 0.95 },
  {
    name: "one slow pair",
    weak: (one, random) => {
      const slow = pick(random, PAIRS);
      return slowerAt(one, 1.9, (pair) => pair === slow);
    },
    right: (advice, person) => advice?.what === "pairs" && advice.on[0] === slowOf(person)[0],
    often: 0.75,
  },
  {
    name: "one slow letter",
    weak: (one, random) => {
      const slow = pick(random, LETTERS);
      return slowerAt(one, 1.9, (pair) => pair[1] === slow);
    },
    right: (advice, person) =>
      advice?.what === "letters" && advice.on[0] === slowOf(person)[0]?.[1],
    often: 0.6,
  },
  {
    name: "looks at the keys",
    weak: (one, random) => ({ ...one, late: 5 + 3 * random(), starts: one.starts + 1 }),
    right: says("eyes"),
    often: 0.95,
  },
  {
    name: "corrects a lot",
    weak: (one, random) => ({ ...one, slips: 0.08 + 0.04 * random() }),
    right: says("mistakes"),
    often: 0.95,
  },
  {
    name: "slow capitals",
    weak: (one, random) => ({ ...one, shift: 3 + 1.5 * random() }),
    right: says("capitals"),
    often: 0.9,
  },
  {
    name: "slow digits",
    weak: (one) => ({ ...one, digits: 4 }),
    right: says("digits"),
    often: 0.95,
    numbers: true,
  },
  {
    name: "slow at the beginning of words",
    weak: (one) => ({ ...one, starts: 3 }),
    right: says("starts"),
    often: 0.95,
  },
];

function week(random: Random, person: Person, manner: Manner, numbers = false): Numbers[] {
  const lines = () => [
    ...someSentences(random, numbers ? 6 : 8),
    ...(numbers ? [numeric(random), numeric(random)] : []),
  ];
  return practice(random, person, italian, lines, { manner }).map(({ run, strokes }) =>
    numbersOf(run, "text", strokes),
  );
}

it.each(CASES)(
  "finds the weakness of a week: $name",
  ({ name, weak, right, often, numbers }) => {
    const random = randomFrom(2026);
    const said = new Map<string, number>();
    let hits = 0;
    for (let one = 0; one < WEEKS; one++) {
      const person = weak(anybody(random), random);
      const manner = one % 2 === 0 ? "stop" : "flow";
      const runs = week(random, person, manner, numbers);
      const advice = adviceOf(recentOf(runs, "it-linux"), italian);
      if (right(advice, person)) hits += 1;
      const what = advice?.what ?? "nothing";
      said.set(what, (said.get(what) ?? 0) + 1);
    }
    if (env["WEEKS"]) console.log(name, `${((100 * hits) / WEEKS).toFixed(1)}%`, said);
    expect(hits / WEEKS, JSON.stringify([...said])).toBeGreaterThanOrEqual(often);
  },
  100_000,
);

it("says nothing after one evening, whatever it saw", () => {
  const random = randomFrom(1);
  const person = { ...anybody(random), slips: 0.12, starts: 3 };
  const lines = () => someSentences(random, 8);
  const evening = practice(random, person, italian, lines, { days: 1, runs: 8 });
  const numbers = evening.map(({ run, strokes }) => numbersOf(run, "text", strokes));
  expect(adviceOf(numbers, italian)).toBeUndefined();
  const other = numbers.slice(4).map((one) => Object.assign({}, one, { day: "2026-01-03" }));
  const next = [...numbers.slice(0, 4), ...other];
  expect(adviceOf(next, italian)).toMatchObject({ what: "mistakes", on: [] });
});
