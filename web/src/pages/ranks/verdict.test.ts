import { expect, test } from "vitest";
import { examOn } from "../../game/fixtures";
import { rankOf } from "../../game/ranks";
import { verdictOf } from "./verdict";

/** The verdict on each test of a season, one after the other. All of them are texts of a passage. */
function verdicts(...speeds: readonly number[]) {
  const exams = speeds.map((speed, index) =>
    examOn(`2027-01-${10 + index}`, speed, { passage: true }),
  );
  const upTo = (count: number) => rankOf(exams.slice(0, count), "it", "it", "2027-02-01");
  return exams.map((exam, index) => verdictOf(upTo(index), upTo(index + 1), exam));
}

test("three tests give a place, then two out of three the next one", () => {
  // Andante 1 at 27, Andante 2 at 31.
  expect(verdicts(28, 25, 30, 30, 31, 30, 33)).toEqual([
    "counted",
    "counted",
    "placed",
    "below",
    "near",
    "below",
    "up",
  ]);
});

test("a rank opens with two texts out of three, and two too slow ones start it again", () => {
  // Largo 3 at 10, Adagio 1 at 15.
  expect(verdicts(12, 12, 12, 16, 12, 12, 12, 12, 16, 12, 16).slice(3)).toEqual([
    "passing",
    "passing",
    "over",
    "passing",
    "over",
    "passing",
    "passing",
    "up",
  ]);
});

test("above the last rank there is nothing", () => {
  expect(verdicts(110, 110, 110, 90).at(-1)).toBe("top");
});
