import { expect, test } from "vitest";
import { addDays } from "../../game/calendar";
import type { Run } from "../../model";
import { numbersOf } from "../../metrics/run";
import { rawOf, speedsOf } from "./facts";
import { run as make, typed } from "./fixtures";

/** 300 letters. */
const run = (day: string, speed: number, place = "test:60s") => {
  const time = (300 * 60_000) / speed;
  return make({
    day,
    at: Date.parse(day),
    place,
    score: { version: 1, typed: 300, right: 290, kept: 300, time },
  });
};
const speeds = (runs: readonly Run[], today: string) =>
  speedsOf(
    runs,
    ({ place }) => (place.startsWith("stop:") ? "practice" : "text"),
    () => "text",
    today,
  );

test("without runs there is nothing to say", () => {
  expect(speeds([], "2026-12-25")).toMatchObject({ latest: [], weeks: [], kinds: [] });
  expect(speeds([], "2026-12-25").usual).toBeUndefined();
});

test("a week with too few runs has no speed, and the one that has just begun is not there", () => {
  const monday = "2026-11-30";
  const runs = [100, 120, 130].map((speed) => run(monday, speed));
  runs.push(run(addDays(monday, 8), 200));
  runs.push(...[140, 150, 160].map((speed) => run(addDays(monday, 15), speed)));
  runs.push(run(addDays(monday, 22), 170));
  const { weeks } = speeds(runs, addDays(monday, 23));
  expect(weeks.map(({ day, speed }) => [day, speed && Math.round(speed)])).toEqual([
    [monday, 120],
    [addDays(monday, 7), undefined],
    [addDays(monday, 14), 150],
  ]);
});

test("the first week has the name of the first day, not of a Monday before it", () => {
  const friday = "2026-12-25";
  const runs = [100, 120, 130].map((speed) => run(friday, speed));
  const later = [100, 120, 130].map((speed) => run(addDays(friday, 6), speed));
  const { weeks } = speeds([...runs, ...later], addDays(friday, 6));
  expect(weeks.map(({ day }) => day)).toEqual([friday, "2026-12-28"]);
});

test("before all the letters are there, exercises are compared with each other", () => {
  const early = [80, 90, 100].map((speed) => run("2026-12-21", speed, "stop:it.fj.1"));
  expect(speeds(early, "2026-12-22")).toMatchObject({ whole: false, usual: { runs: 3 } });
  const late = [200, 210, 220].map((speed) => run("2026-12-22", speed));
  const both = speeds([...early, ...late], "2026-12-22");
  expect(both.whole).toBe(true);
  expect(Math.round(both.usual?.speed ?? 0)).toBe(210);
});

test("says how many runs are missing, and shows the ones that the usual speed rests on", () => {
  expect(speeds([], "2026-12-25").needed).toBe(3);
  const some = Array.from({ length: 12 }, (_, index) => run("2026-12-22", 100 + index));
  expect(speeds(some.slice(0, 2), "2026-12-25")).toMatchObject({ needed: 1 });
  const { needed, latest, usual } = speeds(some, "2026-12-25");
  expect([needed, latest.length, usual?.runs]).toEqual([0, 10, 10]);
});

test("the speed with the wrong keys too counts every letter pressed, and needs the key logs", () => {
  // Ten letters in 1.1 seconds with one wrong key: 11 presses.
  const some = [1, 2, 3].map(() =>
    make({
      lines: ["abcdefghij"],
      score: { version: 1, typed: 10, right: 9, kept: 10, time: 1100 },
    }),
  );
  const numbers = some.map((one) => numbersOf(one, "text", typed("abxcdefghij")));
  expect(numbers[0]?.pressed).toBe(11);
  expect(rawOf(some, numbers)).toBeCloseTo(600);
  expect(rawOf(some, numbers.slice(1))).toBeUndefined();
});
