import { expect, test } from "vitest";
import { italian } from "../../metrics/fixtures";
import type { KeyNumbers, Special } from "../../metrics/totals";
import { keysOf, speedsOf } from "./facts";
import { run } from "./fixtures";
import { headOf } from "./heads";

const fingers = (count: number) => {
  const keys = keysOf([], italian);
  const times = { presses: 100, times: 1, sure: 0, ms: 200 };
  const used = Array.from({ length: count }, (_, finger) => ({ finger, ...times }));
  return headOf("fingers", {
    runs: [],
    keys: { ...keys, times: { ...keys.times, fingers: used } },
  });
};

test("whoever has used two fingers is not told about the others", () => {
  expect(fingers(1).early).toBe(true);
  expect(fingers(2).title).toMatch(/\b2\b/);
  expect(fingers(8).title).not.toMatch(/\d/);
});

/** Words a minute in some new texts of 300 letters, which are sixty words. */
const speed = (...words: number[]) => {
  const runs = words.map((each) =>
    run({ score: { version: 1, typed: 300, right: 290, kept: 300, time: 3_600_000 / each } }),
  );
  const speeds = speedsOf(
    runs,
    runs,
    () => "text",
    () => "text",
    "2026-12-25",
  );
  return headOf("speed", { runs, speeds });
};

test("a speed is never between a number and itself", () => {
  expect(speed(8.1, 8.5, 8.9)).toEqual({
    title: "8 words a minute",
    lead: "Between 8 and 9, 8 times out of 10.",
  });
  expect(speed(8, 9, 10.5).lead).toBe("Between 8 and 10, 8 times out of 10.");
});

const signs = (times: Partial<Record<Special, number>>) => {
  const specials: Partial<Record<Special, KeyNumbers>> = {};
  for (const kind of ["accents", "digits", "marks", "shift"] as const)
    if (times[kind])
      specials[kind] = { strikes: 90, slips: 2, times: times[kind], timed: 90, certain: false };
  return headOf("signs", { runs: [], keys: { ...keysOf([], italian), specials } });
};

test("nobody is told about the capitals or the marks that they have not typed", () => {
  // On the home row of an Italian keyboard is an accent, and on an American one a mark.
  expect(signs({ accents: 1 }).early).toBe(true);
  expect(signs({ marks: 1 }).early).toBe(true);
  expect(signs({ digits: 1, shift: 1 }).early).toBe(true);
  expect(signs({ marks: 1, shift: 1.05 }).title).toMatch(/^Capitals and punctuation/);
  expect(signs({ digits: 1.8 }).title).toMatch(/^A digit takes as long as 1\.8 letters$/);
});

const games = (subject: "speed" | "pairs" | "mistakes") =>
  headOf(subject, { runs: [], keys: keysOf([], italian), kind: "games" });

test("games never promise a speed, however many come", () => {
  for (const subject of ["speed", "pairs"] as const)
    expect(games(subject)).toEqual({ early: true, lead: "Games don’t count toward your speed." });
  expect(games("mistakes").lead).toBe("No exercises yet.");
});
