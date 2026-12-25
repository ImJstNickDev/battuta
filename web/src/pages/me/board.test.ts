import { expect, test } from "vitest";
import { loadLayout } from "../../learn/content";
import { smallCourse } from "../../learn/testing";
import type { KeyTime } from "../../metrics/keys";
import { announced, boardOf, byTimeLost, lastOn, slowestKeys } from "./board";

const met = (row: number, lane: number, lost?: number, slow = false): KeyTime => ({
  row,
  lane,
  strikes: 100,
  slips: 1,
  certain: false,
  needed: lost === undefined ? 5 : 0,
  ...(lost !== undefined && { time: { times: 1.2, lost, slow } }),
});

test("every key of a keyboard is there, from the left, with what is known about it", async () => {
  const board = boardOf(await loadLayout("it-linux"), [met(2, 0, 30), met(4, 5)]);
  expect([...new Set(board.map(({ row }) => row))]).toEqual([0, 1, 2, 3, 4]);
  const home = board.filter(({ row }) => row === 2);
  expect(home.map(({ name }) => name).join("")).toBe("asdfghjklòàù");
  expect(board.filter(({ known }) => known?.time).map(({ name }) => name)).toEqual(["a"]);
  expect(board.at(-1)).toMatchObject({ code: "Space", name: "" });
});

test("says what comes back only while the texts are made for whoever types them", () => {
  const days = new Map([["j", { last: "2026-12-01", step: 0, from: "2026-12-01" }]]);
  const [unit] = smallCourse("it").units;
  if (!unit) throw new Error("a course without units");
  expect(announced({ unit, finished: false }, days, "2026-12-25")).toEqual(["j"]);
  const pages = { ...unit, source: "file:languages/it/branches/long.txt#1-5" };
  expect(announced({ unit: pages, finished: false }, days, "2026-12-25")).toEqual([]);
  expect(announced({ unit, finished: true }, days, "2026-12-25")).toEqual([]);
});

test("a key was pressed on the day of the last character that it gives, with Shift too", async () => {
  const layout = await loadLayout("us");
  const days = new Map([
    ["1", { last: "2026-11-15" }],
    ["!", { last: "2026-12-25" }],
    ["q", { last: "2026-12-01" }],
    [" ", { last: "2026-12-24" }],
  ]);
  const last = (code: string) => lastOn(layout, code, days);
  expect(last("Digit1")).toBe("2026-12-25");
  expect(last("KeyQ")).toBe("2026-12-01");
  expect(last("KeyW")).toBeUndefined();
  expect(last("Space")).toBe("2026-12-24");
});

test("the keys that take the most time come first, and only the sure ones are slow", async () => {
  const layout = await loadLayout("us");
  const board = boardOf(layout, [
    met(2, 0, 10, true),
    met(2, 1, 40, true),
    met(2, 2, 90),
    met(2, 3),
  ]);
  expect(slowestKeys(board).map(({ name }) => name)).toEqual(["s", "a"]);
  expect(
    byTimeLost(board)
      .slice(0, 3)
      .map(({ name }) => name),
  ).toEqual(["d", "s", "a"]);
  expect(slowestKeys(boardOf(layout, []))).toEqual([]);
});
