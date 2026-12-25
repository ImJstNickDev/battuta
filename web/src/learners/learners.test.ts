/**
 * A few people who live the first weeks. `LEARNERS=1000 pnpm --filter @battuta/web learners` lets a
 * thousand of them live a whole year, and prints the tables of docs/research/course.md.
 */
import { expect, it } from "vitest";
import { loadLayout } from "../learn/content";
import { sentencesIn } from "../learn/sentences";
import { live, type Person } from "./learner";
import { personFrom } from "./people";
import { factsOf, tablesOf } from "./report";

const many = Number(process.env["LEARNERS"] ?? 0);

const typical: Person = {
  ...personFrom(0),
  language: "it",
  keyboard: "it-windows",
  start: 8,
  best: 48,
  half: 41,
  slips: 3,
  minutes: [15, 15, 15, 15, 15, 15, 15],
  away: 0,
  skips: false,
  nerves: 1,
};

const PEOPLE: readonly (readonly [name: string, person: Person])[] = [
  ["somebody typical", typical],
  [
    "somebody very slow and very careless, with one good hand",
    {
      ...typical,
      language: "en",
      keyboard: "us",
      start: 4,
      best: 24,
      slips: 9,
      weak: [0, 1, 2, 3, 4],
      nerves: 1.5,
    },
  ],
  [
    "somebody fast who jumps",
    { ...typical, keyboard: "us", start: 75, best: 95, knows: true, skips: true },
  ],
];

it.skipIf(many > 0).each(PEOPLE)(
  "%s goes on, and is rewarded for it",
  async (_, person) => {
    const life = await live(person, 30);
    const facts = factsOf(life, await loadLayout(person.keyboard));
    expect(facts.strange).toEqual([]);
    // Nobody stays before a challenge, and nobody waits weeks for the first thing. Of many lives of
    // the slowest one, most need five or six times for the hardest challenge, and a few need seven.
    expect(Math.max(0, ...facts.tries)).toBeLessThanOrEqual(7);
    expect(life.path.unit.number).toBeGreaterThan(5);
    expect(facts.first).toBeLessThan(12);
    expect(facts.reviews).toBeLessThan(40);
    // Points for what is typed, never a day without any for who has typed.
    expect(life.earned.every((points, day) => points > (life.earned[day - 1] ?? 0))).toBe(true);
    // Most sentences are met once.
    const met = life.typed
      .filter(({ stop }) => stop.kind === "sentences")
      .flatMap(({ text }) => sentencesIn(text.lines.join(" ")));
    if (met.length > 50) expect(new Set(met).size / met.length).toBeGreaterThan(0.9);
  },
  60_000,
);

it.runIf(many > 0)("many people live a year", { timeout: 86_400_000 }, async () => {
  const people = [];
  for (let number = 0; number < many; number++) {
    const person = personFrom(number);
    people.push(factsOf(await live(person, 365, number), await loadLayout(person.keyboard)));
  }
  console.log(tablesOf(people));
});
