import { expect, it } from "vitest";
import type { Run } from "../model";
import { isLook, leftOf, looksOf, shareOf } from "./look";

let at = 0;
const run = (place: string, kept = 100): Run => ({
  id: String(++at),
  at,
  day: "2026-12-25",
  place,
  language: "it",
  layout: "it-linux",
  lines: ["il gatto"],
  glue: " ",
  manner: "flow",
  score: { version: 1, typed: 100, right: kept, kept, time: 30_000 },
  grain: 1,
});

const kept = (runs: readonly Run[]) =>
  looksOf(runs, "it").map(({ usual, covered }) => [usual.score.kept, covered?.score.kept]);

it("puts the two lines of each time together", () => {
  const first = [run("start:it", 90), run("start:it.covered", 40), run("stop:it.fj.1")];
  const gone = [run("start:it", 91), run("test:60s"), run("start:it.covered", 1)];
  const english = [run("start:en", 1), run("start:en.covered", 1), run("test:60s")];
  const last = [run("start:it", 95), run("start:it.covered", 80)];
  expect(kept([...first, ...gone, ...english, ...last])).toEqual([
    [90, 40],
    [91, undefined],
    [95, 80],
  ]);
});

it("keeps every try, also of somebody who tries again at once", () => {
  const twice = [run("start:it", 90), run("start:it.covered", 40), run("start:it", 92)];
  expect(kept([...twice, run("start:it.covered", 41)])).toEqual([
    [90, 40],
    [92, 41],
  ]);
});

it("compares nothing when most letters of a line are wrong, or a line is missing", () => {
  const [usual, covered] = [run("start:it", 90), run("start:it.covered", 72)];
  expect(shareOf({ usual, covered })).toBeCloseTo(0.8);
  expect(shareOf({ usual, covered: run("start:it.covered", 50) })).toBeUndefined();
  expect(shareOf({ usual: run("start:it", 50), covered })).toBeUndefined();
  expect(shareOf({ usual })).toBeUndefined();
});

it("never says that more than all of the speed is left", () => {
  const [usual, covered] = [run("start:it", 80).score, run("start:it.covered", 100).score];
  expect(leftOf(usual, covered)).toBe(1);
  expect(leftOf(covered, usual)).toBeCloseTo(0.8);
});

it("still knows the speed test with the hands covered of version 0.9.0", () => {
  expect(isLook("test:60s.sentences.covered")).toBe(true);
  expect(isLook("test:60s.sentences")).toBe(false);
  expect(looksOf([run("test:60s.sentences.covered")], "it")).toEqual([]);
});
