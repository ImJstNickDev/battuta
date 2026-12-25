import { describe, expect, it } from "vitest";
import { characters } from "../engine/typing";
import type { Run, Score } from "../model";
import { lastRun, levelOf, testAt, testPlace, TESTS, usualIn, wrongIn } from "./free";

let at = 0;
const run = (place: string, score: Partial<Score> = {}, more: Partial<Run> = {}): Run => ({
  id: `run-${++at}`,
  at,
  day: "2027-01-04",
  place,
  language: "it",
  layout: "it-windows",
  lines: ["ciao"],
  glue: " ",
  manner: "flow",
  grain: 1,
  score: { version: 1, typed: 100, right: 95, kept: 100, time: 60_000, ...score },
  ...more,
});

const speeds = (place: string, ...kept: number[]) => kept.map((one) => run(place, { kept: one }));

describe("places of the tests", () => {
  it("say the whole test, there and back", () => {
    for (const test of TESTS)
      for (const of of ["words", "sentences"] as const) {
        const place = testPlace({ ...test, of });
        expect(testAt(place)).toEqual({ ...test, of });
        expect(testAt(`${place}.again`)).toEqual({ ...test, of });
        const covered = { ...test, of, covered: true };
        expect(testAt(testPlace(covered))).toEqual(covered);
      }
  });

  it("do not make a test out of an address written by hand", () => {
    for (const place of ["test:61s", "test:60w", "test:60s.poems", "test:", "stop:it.fj.1"])
      expect(testAt(place)).toBeUndefined();
  });
});

describe("the usual speed", () => {
  it("waits for three tests, and is not moved by a lucky one", () => {
    const [now, ...before] = [run("test:60s"), ...speeds("test:60s", 200, 210)];
    const last = { ...now, at: 1e6 } as Run;
    expect(usualIn(last, before)).toMatchObject({ missing: 1 });
    expect(usualIn(last, [...before, ...speeds("test:60s", 400)])).toMatchObject({ speed: 210 });
    expect(usualIn(last, [...before, ...speeds("test:60s", 220, 400)]).speed).toBe(215);
  });

  it("looks at the last ten of the same kind, before this one", () => {
    const others = [
      ...speeds("test:60s", ...Array.from({ length: 20 }, () => 100)),
      ...speeds("test:60s", ...Array.from({ length: 10 }, () => 200)),
      ...speeds("test:30s", ...Array.from({ length: 10 }, () => 900)),
      ...speeds("test:60s.again", 900, 900, 900),
      run("test:60s", { kept: 900 }, { language: "en" }),
      run("test:60s", { kept: 900 }, { layout: "us" }),
    ];
    const now = run("test:60s.again", { kept: 900 });
    const later = run("test:60s", { kept: 900 });
    const usual = usualIn(now, [...others, now, later]);
    expect(usual.speed).toBe(200);
    expect(usual.runs).toHaveLength(10);
  });
});

describe("games", () => {
  it("begin near the speed of the person, and go up one level at a time", () => {
    expect(levelOf("rain", [], 0)).toBe(1);
    expect(levelOf("rain", [], 250)).toBe(16);
    const lost = run("game:rain.16", { words: { taken: 17, all: 20 } });
    const won = run("game:rain.16", { words: { taken: 18, all: 20 } });
    expect(levelOf("rain", [lost], 250)).toBe(15);
    expect(levelOf("rain", [lost, won], 250)).toBe(17);
    // An easier one, played later for fun, takes nothing away.
    expect(levelOf("rain", [won, run("game:rain.3", { words: { taken: 20, all: 20 } })], 0)).toBe(
      17,
    );
    expect(levelOf("echo", [won], 0)).toBe(1);
  });
});

it("knows the last thing done here, whatever the path did after it", () => {
  const runs = [run("game:rain.2"), run("code:rust"), run("stop:it.fj.1")];
  expect(lastRun(runs)?.place).toBe("code:rust");
  expect(lastRun(runs, "game")?.place).toBe("game:rain.2");
  expect(lastRun(runs, "text")).toBeUndefined();
});

it("puts the letters that went wrong more often first", () => {
  const slipped = [false, true, true, false, true, true];
  expect(wrongIn(characters("perché"), slipped)).toEqual([
    { letter: "e", times: 1 },
    { letter: "r", times: 1 },
    { letter: "h", times: 1 },
    { letter: "é", times: 1 },
  ]);
  expect(wrongIn(characters("sassi"), [true, false, true, true, true])[0]).toEqual({
    letter: "s",
    times: 3,
  });
});
