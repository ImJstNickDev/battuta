import { expect, test } from "vitest";
import { run as make } from "./fixtures";
import { loadLayout } from "../../learn/content";
import { columnsOf, daysOf, keysFor, longestOf, minutesOf } from "./practice";

const run = (day: string, minutes: number) =>
  make({ day, score: { version: 1, typed: 9, right: 9, kept: 9, time: minutes * 60_000 } });

test("counts minutes and days", () => {
  const runs = [run("2026-12-20", 2), run("2026-12-20", 1.5), run("2026-12-24", 3)];
  expect(minutesOf(runs)).toBe(6.5);
  expect(daysOf(runs)).toBe(2);
});

test("keeps the empty days, from the first run to today", () => {
  const columns = columnsOf([run("2026-12-24", 3), run("2026-12-21", 1)], "2026-12-25");
  expect(columns.map(({ minutes }) => minutes)).toEqual([1, 0, 0, 3, 0]);
  expect(columns.at(-1)?.day).toBe("2026-12-25");
});

test("a long time is told in weeks, and loses no minute", () => {
  const runs = [run("2026-08-05", 4), run("2026-08-09", 1), run("2026-12-25", 2)];
  const columns = columnsOf(runs, "2026-12-25");
  expect(columns[0]).toEqual({ day: "2026-08-03", minutes: 5, runs: 2 });
  expect(columns.at(-1)).toEqual({ day: "2026-12-21", minutes: 2, runs: 1 });
  expect(columns.length).toBe(21);
});

test("the longest day is all its runs together, and the latest of two that are alike", () => {
  expect(longestOf([])).toBeUndefined();
  const runs = [run("2026-12-20", 2), run("2026-12-21", 3), run("2026-12-20", 2)];
  expect(longestOf(runs)).toEqual({ day: "2026-12-20", minutes: 4 });
  expect(longestOf([...runs, run("2026-12-23", 4)])).toEqual({ day: "2026-12-23", minutes: 4 });
});

test("a key counts once, whatever it types, and the space bar never does", async () => {
  const layout = await loadLayout("it-linux");
  expect(keysFor(layout, ["f", "F", "è", "[", " "])).toBe(2);
  expect(keysFor(layout, [])).toBe(0);
});
