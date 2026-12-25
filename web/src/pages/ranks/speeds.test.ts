import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { examOn, runOf, typedOn } from "../../game/fixtures";
import { rankOf } from "../../game/ranks";
import { readCourse } from "../../learn/course";
import type { Exam } from "../../model";
import { lately, likely, pastOf, typical, validOf } from "./speeds";

const PAIR = { language: "it", layout: "it" };

function tries(...exams: readonly Exam[]) {
  const rank = rankOf(exams, "it", "it", "2027-02-01");
  return lately(validOf(exams, rank, PAIR), rank).map(({ speed }) => speed / 5);
}

const day = (number: number) => `2027-01-${10 + number}`;
const placed = [28, 28, 28].map((speed, index) => examOn(day(index), speed));

test("the tests shown are those that the rank still counts", () => {
  expect(tries(...placed.slice(0, 2))).toEqual([28, 28]);
  expect(tries(...placed)).toEqual([]);
  expect(tries(...placed, examOn(day(4), 29), examOn(day(5), 32))).toEqual([29, 32]);
  // Three that were not enough: only the last two still count.
  expect(tries(...placed, ...[29, 32, 30].map((speed, i) => examOn(day(4 + i), speed)))).toEqual([
    32, 30,
  ]);
});

test("other keyboards, other seasons and careless tests stay out", () => {
  const others = [
    examOn(day(5), 90, { layout: "us" }),
    examOn(day(6), 90, { accuracy: 91 }),
    examOn("2026-12-31", 90),
  ];
  expect(tries(...others, ...placed.slice(0, 1))).toEqual([28]);
});

test("one bad test does not change the usual speed", () => {
  expect(typical([])).toBeUndefined();
  expect(typical([30, 34, 12].map((speed, index) => examOn(day(index), speed)))).toBe(150);
});

const season = (month: string, speed: number) =>
  [10, 11, 12].map((number) => examOn(`${month}-${number}`, speed));
const shown = (...exams: readonly Exam[]) =>
  pastOf(rankOf(exams, "it", "it", "2027-02-01")).map((one) => one.season);

test("of the past there is the last season, and the best one before it", () => {
  expect(shown()).toEqual([]);
  expect(shown(...season("2026-11", 20))).toEqual(["2026-4"]);
  expect(
    shown(
      ...season("2026-02", 40),
      ...season("2026-05", 60),
      ...season("2026-08", 30),
      ...season("2026-11", 20),
    ),
  ).toEqual(["2026-4", "2026-2"]);
});

const three = (place: string) =>
  [1, 2, 3].map((index) =>
    Object.assign(runOf(typedOn(day(index), place), index), { lines: [`${place} ${index}`] }),
  );

test("before the first test, only real texts say how fast somebody is", () => {
  const file = new URL("../../../../content/languages/it/course.json", import.meta.url);
  const course = readCourse(JSON.parse(readFileSync(file, "utf8")));
  expect(likely(three("stop:it.fj.1"), PAIR, course)).toBeUndefined();
  expect(likely(three("test:60s").slice(1), PAIR, course)).toBeUndefined();
  expect(likely(three("test:60s"), PAIR, course)).toBe(100);
  expect(likely(three("test:60s"), { language: "en", layout: "it" }, course)).toBeUndefined();
});
