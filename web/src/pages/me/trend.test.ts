import { expect, test } from "vitest";
import { addDays } from "../../game/calendar";
import { speedsOf } from "./facts";
import { run } from "./fixtures";
import { nextStep } from "./say";
import { trendIn } from "./trend";

const TODAY = "2026-12-25";

/** Words a minute: as a rule now, then the two periods that are compared. */
const told = (usual: number, before: number, now: number) =>
  trendIn(
    {
      whole: true,
      needed: 0,
      latest: [],
      weeks: [],
      usual: { speed: usual * 5, low: 0, high: 0, runs: 10 },
      progress: {
        state: now > before ? "faster" : "slower",
        before: { speed: before * 5, usual: before * 5, day: "2026-12-01" },
        now: { speed: now * 5, day: "2026-12-15" },
        needed: { letters: 0, days: 0 },
      },
    },
    TODAY,
  );

/** Words a minute in two new texts of each of these days: 300 letters are sixty words. */
const after = (days: Readonly<Record<string, number>>) => {
  const runs = Object.entries(days).flatMap(([day, words]) =>
    [1, 2].map((text) =>
      run({
        day,
        at: Date.parse(day) + text,
        score: { version: 1, typed: 300, right: 290, kept: 300, time: 3_600_000 / words },
      }),
    ),
  );
  return trendIn(
    speedsOf(
      runs,
      runs,
      () => "text",
      () => "text",
      TODAY,
    ),
    TODAY,
  );
};

test("the sentence never denies the speed above it", () => {
  expect(told(43, 40, 44)).toBe("3 weeks ago it was 40.");
  expect(told(39, 40, 44)).toBe("In 2 weeks your average went from 40 to 44.");
  expect(told(36, 40, 35)).toBe("3 weeks ago it was 40.");
  expect(told(41, 40, 35)).toBe("In 2 weeks your average went from 40 to 35.");
});

test("the weeks are counted back from today", () => {
  const before = { "2026-11-29": 36, "2026-11-30": 36, "2026-12-01": 36 };
  const now = { "2026-12-13": 42, "2026-12-18": 42, "2026-12-25": 42 };
  expect(after({ ...before, ...now })).toBe("4 weeks ago it was 36.");
});

test("a speed is steady only when a change would have been seen", () => {
  const before = { "2026-12-01": 25, "2026-12-02": 35, "2026-12-03": 30 };
  const now = { "2026-12-13": 41, "2026-12-18": 31, "2026-12-25": 36 };
  expect(after({ ...before, ...now })).toBe("Type more new texts to see if you’re getting faster.");
  const days = [-28, -27, -26, -25, -24, -23, -5, -4, -3, -2, -1, 0];
  const same = days.map((day) => [addDays(TODAY, day), 40]);
  expect(after(Object.fromEntries(same))).toBe("Your speed is steady.");
});

test("whoever types only code reads what to do, and no number of days that stays the same", () => {
  const first = "2026-11-02";
  const runs = Array.from({ length: 45 }, (_, at) => {
    const day = addDays(first, at);
    return run({ day, at: Date.parse(day), place: at < 5 ? "test:60s" : "stop:en.code" });
  });
  const said = [20, 30, 44].map((at) => {
    const [some, today] = [runs.slice(0, at + 1), addDays(first, at)];
    const groupOf = ({ place }: { place: string }) =>
      place.startsWith("test:") ? "text" : "practice";
    return trendIn(
      speedsOf(some, some, groupOf, () => "text", today),
      today,
    );
  });
  const what = "Take a few speed tests on different days to see if you’re getting faster.";
  expect(said).toEqual([what, what, what]);
});

test("the next step is a round number, and higher than what somebody has done", () => {
  const steps = [9, 28, 43, 44, 45, 46].map((words) => nextStep(words * 5).speed / 5);
  expect(steps).toEqual([15, 30, 45, 50, 50, 50]);
});
