import { expect, test } from "vitest";
import { nextStep } from "./say";
import { trendIn } from "./trend";

/** Words a minute: as a rule now, then the two periods that are compared. */
const told = (usual: number, before: number, now: number) =>
  trendIn({
    whole: true,
    needed: 0,
    latest: [],
    weeks: [],
    usual: { speed: usual * 5, low: 0, high: 0, runs: 10 },
    progress: {
      state: now > before ? "faster" : "slower",
      before: { speed: before * 5, from: "2026-12-01" },
      now: { speed: now * 5, from: "2026-12-15" },
      needed: { letters: 0, days: 0 },
    },
  });

test("the sentence never denies the speed above it", () => {
  expect(told(43, 40, 44)).toBe("You are faster than 2 weeks ago: it was 40 then.");
  expect(told(39, 40, 44)).toMatch(
    /^On average .* from 40 to 44: only the latest runs were slower/,
  );
  expect(told(36, 40, 35)).toBe("You are slower than 2 weeks ago: it was 40 then.");
  expect(told(41, 40, 35)).toMatch(/only the latest runs were better/);
});

test("the next step is a round number, and higher than what somebody has done", () => {
  const steps = [9, 28, 43, 44, 45, 46].map((words) => nextStep(words * 5).speed / 5);
  expect(steps).toEqual([15, 30, 45, 50, 50, 50]);
});
