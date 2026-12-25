import { describe, expect, it } from "vitest";
import type { Run } from "../model";
import { isFull } from "./points";
import { unrested } from "./rest";

const MINUTE = 60_000;
/** A run that begins and lasts so many minutes. */
const run = (from: number, lasting: number): Run => ({
  id: `${from}`,
  at: from * MINUTE,
  day: "2026-12-25",
  place: "stop:it.fj.meet",
  language: "it",
  layout: "it-linux",
  lines: ["f"],
  glue: " ",
  manner: "stop",
  score: { typed: 1, right: 1, kept: 1, time: lasting * MINUTE, version: 1 },
  grain: 1,
});
/** What each end says, for runs of two minutes that begin at those minutes. */
const told = (...starts: number[]) => {
  const runs = starts.map((from) => run(from, 2));
  return runs.map((one, index) => unrested(runs.slice(0, index), one));
};

describe("the minutes without a rest", () => {
  it("are told once every half hour", () => {
    const starts = Array.from({ length: 22 }, (_, index) => index * 3);
    const all = told(...starts);
    expect(all.filter((minutes) => minutes > 0)).toEqual([30, 60]);
    // The run that ends at minute 32 is the first after half an hour.
    expect(all.indexOf(30)).toBe(10);
  });

  it("begin again after five minutes away", () => {
    expect(told(0, 4, 8, 12, 16, 20, 24, 31, 35, 39)).toEqual(Array(10).fill(0));
  });

  it("are not told by the first run, however long it is", () => {
    expect(told(0)).toEqual([0]);
    expect(unrested([], run(0, 31))).toBe(30);
  });

  it("do not look at a run from a clock that is ahead", () => {
    expect(unrested([run(0, 2), run(500, 2)], run(3, 2))).toBe(0);
  });
});

describe("a day that has given all its points", () => {
  const runs = Array.from({ length: 30 }, (_, index) => run(index * 3, 2));

  it("has sixty minutes of typing", () => {
    expect(isFull(runs.slice(1), "2026-12-25")).toBe(false);
    expect(isFull(runs, "2026-12-25")).toBe(true);
  });

  it("is not the day after", () => expect(isFull(runs, "2026-12-26")).toBe(false));
});
