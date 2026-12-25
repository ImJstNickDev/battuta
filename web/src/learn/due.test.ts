import { expect, it } from "vitest";
import { addDays } from "../game/calendar";
import type { Numbers } from "../metrics/run";
import type { Run } from "../model";
import { dueOf, metIn } from "./due";

const FIRST = "2026-09-01";
let ids = 0;
const run = (day: number, text: string, more: Partial<Run> = {}): Run => ({
  id: String(++ids),
  at: day,
  day: addDays(FIRST, day),
  place: "stop:it.fj.1",
  language: "it",
  layout: "it-linux",
  lines: [text],
  glue: " ",
  manner: "stop",
  score: { version: 1, typed: text.length, right: text.length, kept: text.length, time: 9_000 },
  grain: 1,
  ...more,
});
const known = new Set(["a", "k", "K", " ", "ù"]);
const due = (
  runs: readonly Run[],
  day: number,
  numbers: readonly Pick<Numbers, "id" | "letters">[] = [],
) => dueOf(metIn(runs, numbers), known, addDays(FIRST, day));

it("asks for a character after gaps that grow", () => {
  const runs = [run(0, "a k")];
  expect(due(runs, 0)).toEqual([]);
  for (const [day, gap] of [
    [1, 3],
    [4, 7],
    [11, 21],
    [32, 21],
  ] as const) {
    expect(due(runs, day), `day ${day}`).toContain("k");
    runs.push(run(day, "a k"));
    expect(due(runs, day + gap - 1), `day ${day} and ${gap - 1}`).toEqual([]);
  }
});

it("begins again from the shortest gap when it went badly", () => {
  const runs = [0, 1, 4, 11].map((day) => run(day, "a k"));
  const last = run(32, "a k k k");
  const wrong = { id: last.id, letters: [["k", 3, 2, 0, 0]] } as const;
  expect(due([...runs, last], 33)).toEqual([]);
  expect(due([...runs, last], 33, [wrong])).toEqual(["k"]);
});

it("puts first what was not typed for longest, and nothing that was never typed", () => {
  expect(due([run(0, "K"), run(5, "a")], 40)).toEqual(["k", "a"]);
});

it("does not count what the clock left out, nor the line with the hands covered", () => {
  const short = run(0, "a k", { score: { version: 1, typed: 1, right: 1, kept: 1, time: 900 } });
  expect(due([short, run(0, "k", { place: "start:it.covered" })], 40)).toEqual(["a"]);
});

it("is quick with 5,000 runs", () => {
  const text = "il gatto dorme già da ore sul divano e sogna ".repeat(60);
  // Some thirty milliseconds, and half a second with a set for each letter. The quickest of many:
  // the machine may be busy with something else.
  const times = Array.from({ length: 10 }, () => {
    // Other runs: what was read once is known.
    const runs = Array.from({ length: 5000 }, (_, at) => run(Math.floor(at / 7), text));
    const start = performance.now();
    expect(metIn(runs, []).has("g")).toBe(true);
    return performance.now() - start;
  });
  expect(Math.min(...times)).toBeLessThan(250);
});
