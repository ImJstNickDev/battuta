import { expect, test } from "vitest";
import { loadLayout } from "../../learn/content";
import type { KeyTime } from "../../metrics/keys";
import { boardOf, byTimeLost, slowestKeys } from "./board";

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
