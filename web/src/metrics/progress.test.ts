import { expect, it } from "vitest";
import { below, type Random, randomFrom } from "../engine/typist";
import type { Run } from "../model";
import { comparableOf, daysOf, progressOf, shareOf, typicalOf, unseenOf } from "./progress";

const IT = { language: "it", layout: "it-linux" };
const START = Date.UTC(2026, 0, 1);
const dayAt = (day: number) => new Date(START + day * 86_400_000).toISOString().slice(0, 10);

let count = 0;

/** `speed` in letters a minute. Without `lines` the text is new. */
function run(day: number, speed: number, typed = 400, lines = [`text ${++count}`]): Run {
  return {
    ...IT,
    id: String(count),
    at: START + day * 86_400_000 + count,
    day: dayAt(day),
    place: "text:own",
    lines,
    glue: " ",
    manner: "stop",
    score: { version: 1, typed, right: typed - 8, kept: typed, time: (typed * 60_000) / speed },
    grain: 1,
  };
}

/** Days in a row, three runs in each, around a speed that is never quite the same. */
function days(random: Random, from: number, length: number, speed: number): Run[] {
  const noise = (size: number) => 1 + size * (random() + random() + random() - 1.5);
  return Array.from({ length }, (_, day) => {
    const mood = noise(0.1);
    return [1, 2, 3].map(() => run(from + day, speed * mood * noise(0.15), 250));
  }).flat();
}

it("compares only new texts, of real language, on one keyboard", () => {
  const known = ["Il polpo ha tre cuori.", "Chi dorme non piglia pesci."];
  const all = [
    run(1, 210, 400, known),
    run(2, 260, 400, [...known, "Oggi piove."]),
    run(3, 220, 400, ["Domani esco presto, ci vediamo al bar.", "Il gatto non risponde mai."]),
    { ...run(3, 100), layout: "us" },
    { ...run(4, 100), language: "en" },
    run(4, 300, 12),
    { ...run(4, 90), place: "stop:it.fj.1" },
    // Hammered from the first key to the last.
    { ...run(4, 90), score: { version: 1 as const, typed: 60, right: 0, kept: 0, time: 9000 } },
    // Read and typed on another keyboard: the text is known here as well.
    { ...run(5, 100, 400, ["La luna sposta il mare."]), layout: "us" },
    run(6, 250, 400, ["La luna sposta il mare."]),
  ];
  const kept = comparableOf(all.toReversed(), IT, ({ place }) =>
    place.startsWith("stop") ? "practice" : "text",
  );
  expect(kept.map(({ day }) => day)).toEqual([dayAt(1), dayAt(3)]);
  expect(unseenOf(all)).toHaveLength(8);
});

it("gives a usual speed with its range, and no record", () => {
  const speeds = [200, 900, 210, 190, 205, 195, 220, 180, 200, 215, 185];
  expect(typicalOf([200, 210].map((speed) => run(1, speed)))).toBeUndefined();
  const typical = typicalOf(speeds.map((speed) => run(1, speed)));
  expect(typical?.runs).toBe(10);
  expect(typical?.speed).toBeCloseTo(202.5, 6);
  expect(typical?.low).toBeCloseTo(184.5, 6);
  expect(typical?.high).toBeLessThan(300);
});

it("says what was usual then, whatever one bad day was like", () => {
  const then = [0, 1, 2].map((day) => run(day, day === 1 ? 100 : 200, 600));
  const { state, before } = progressOf(
    [...then, ...[30, 31, 32, 33].map((day) => run(day, 300, 600))],
    dayAt(33),
  );
  expect(state).toBe("faster");
  expect(before?.speed).toBeLessThan(170);
  expect(before?.usual).toBeCloseTo(200, 6);
});

it("says what is still needed before there is anything to compare", () => {
  const random = randomFrom(1);
  expect(progressOf([], dayAt(0))).toEqual({
    state: "measuring",
    needed: { letters: 2400, days: 6 },
  });
  const some = progressOf(days(random, 0, 4, 200), dayAt(4));
  // Two of the four days are enough for the first period only with a third one.
  expect(some).toEqual({ state: "measuring", needed: { letters: 450, days: 2 } });
  // A beginner is compared with the first days, not with a month that does not exist.
  expect(progressOf(days(random, 0, 12, 200), dayAt(11)).state).toBe("same");
  // Somebody who stopped long ago has nothing that says how they are now.
  expect(progressOf(days(random, 0, 12, 200), dayAt(60)).state).toBe("measuring");
});

it.each([
  // Whoever is the same is hardly ever told otherwise, not even after few days.
  { faster: 1, length: 3, answer: "same", often: 0.95 },
  { faster: 1, length: 12, answer: "same", often: 0.97 },
  { faster: 1.05, length: 12, answer: "same", often: 0.95 },
  { faster: 1.2, length: 6, answer: "faster", often: 0.9 },
  { faster: 0.8, length: 6, answer: "slower", often: 0.9 },
])(
  "sees $faster times the speed in $length days as $answer",
  ({ faster, length, answer, often }) => {
    const random = randomFrom(9);
    let [right, inside] = [0, 0];
    const people = 300;
    for (let person = 0; person < people; person++) {
      const speed = 80 + below(random, 300);
      const runs = [...days(random, 0, length, speed), ...days(random, 28, length, speed * faster)];
      const { state, low = 0, high = 0 } = progressOf(runs, dayAt(27 + length));
      if (state === answer) right += 1;
      if (low <= 100 * (faster - 1) && 100 * (faster - 1) <= high) inside += 1;
    }
    expect(right / people).toBeGreaterThanOrEqual(often);
    expect(inside / people).toBeGreaterThan(0.93);
  },
);

it("asks for more text only while a change could still hide", () => {
  const random = randomFrom(3);
  const wild = [200, 260, 190].flatMap((speed, day) => [run(day, speed), run(28 + day, speed + 9)]);
  const unsure = progressOf(
    wild.toSorted((a, b) => a.at - b.at),
    dayAt(31),
  );
  expect(unsure.state).toBe("same");
  expect(unsure.needed.letters).toBeGreaterThan(200);
  expect(unsure.needed.days).toBeGreaterThan(0);
  const sure = progressOf([...days(random, 0, 14, 200), ...days(random, 28, 14, 204)], dayAt(41));
  expect(sure).toMatchObject({ state: "same", needed: { letters: 0, days: 0 } });
});

it("adds up the days", () => {
  const typed = [run(2, 200, 400), run(1, 100, 100), run(2, 400, 200)];
  expect(daysOf(typed)).toEqual([
    { day: dayAt(1), time: 60_000, typed: 100, right: 92, kept: 100 },
    { day: dayAt(2), time: 150_000, typed: 600, right: 584, kept: 600 },
  ]);
});

it("knows how much of a language some letters give", () => {
  const words = [
    ["la", 60],
    ["sala", 10],
    ["perché", 30],
  ] as const;
  expect(shareOf(words, new Set("las"))).toBeCloseTo(0.7, 9);
  expect(shareOf(words, new Set("lasperch"))).toBeCloseTo(0.7, 9);
  expect(shareOf([], new Set("l"))).toBe(0);
});
