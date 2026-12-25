import { describe, expect, it } from "vitest";
import { named } from "../../app/names";
import type { Course, StopState, Unit } from "../../learn/types";
import { overwriteGetLocale } from "../../paraglide/runtime";
import {
  afterPath,
  fitted,
  lasting,
  repairOf,
  rowOf,
  spotOf,
  starsIn,
  weekday,
  widestOfTwo,
  written,
} from "./items";

overwriteGetLocale(() => "it");

/** What the last step says when that much of it is in the window. `d` is a design pixel. */
const last = (name: string, hint: string, seen: number, d: number) =>
  written({ name, hint }, { width: seen, height: 320, enough: 0.24 * seen, d });

const PRIZE = { name: "D e K", hint: "" };
const stop = (id: string, state: StopState["state"], more: Partial<StopState> = {}): StopState => ({
  stop: { id, kind: "words", minutes: 2 },
  place: `stop:${id}`,
  state,
  stars: 0,
  review: false,
  ...more,
});

const UNIT: Unit = {
  id: "it.fj",
  number: 1,
  group: "it.home",
  kind: "keys",
  names: {},
  keys: [],
  known: new Set(),
  stops: [],
};

it("numbers a unit in its section, and names the section with its first one", () => {
  const units: Unit[] = [
    { ...UNIT, number: 10, group: "it.top" },
    { ...UNIT, number: 11, group: "it.top" },
  ];
  const top = { id: "it.top", names: { it: "Riga sopra" }, units };
  const course: Course = { language: "it", units, sections: [top], branches: [] };
  expect(units.map((unit) => spotOf(course, unit))).toEqual(["Riga sopra", "unità 2"]);
});

const row = (state: "done" | "now" | "later", stops: readonly StopState[]) =>
  rowOf({ stateOf: () => state, stopsOf: () => stops }, UNIT, PRIZE);

describe("the stops of a unit", () => {
  it("can be typed up to the one of now", () => {
    const { items, here } = row("now", [stop("a", "done"), stop("b", "now"), stop("c", "later")]);
    expect(here).toBe(1);
    expect(items.map(({ place }) => place)).toEqual(["stop:a", "stop:b", undefined]);
  });

  it("leave the ball elsewhere when the unit is behind, even with its hard stop still to win", () => {
    const hard = stop("x", "now", {
      stop: { id: "x", kind: "hard", minutes: 4, needed: 95 },
      place: "hard:x",
    });
    const { items, here } = row("done", [stop("a", "done"), hard]);
    expect(here).toBe(-1);
    expect(items[1]).toMatchObject({ extra: true, place: "hard:x" });
  });

  it("name a review that was added, and say what a challenge asks for", () => {
    const { items } = row("now", [
      stop("a", "now", { review: true }),
      stop("b", "later", { stop: { id: "b", kind: "challenge", minutes: 3, needed: 90 } }),
    ]);
    expect(items[0]?.name).toBe("Ripasso");
    expect(items[1]?.task).toContain("90");
  });
});

it("writes times and days in the language of the interface", () => {
  expect([lasting(1), lasting(0.5), lasting(1.5)]).toEqual([
    "1 minuto",
    "30 secondi",
    "1,5 minuti",
  ]);
  expect([weekday("2026-12-24"), weekday("2026-12-24", -3, "long")]).toEqual(["gio", "lunedì"]);
});

describe("the name at the end of a row", () => {
  it("is broken between words, and only when that makes it larger", () => {
    expect(fitted("D e K", 170, 300, 50).lines).toEqual(["D e K"]);
    expect(fitted("E and I", 170, 300, 50).lines).toEqual(["E and I"]);
    expect(fitted("Dita vicine", 170, 300, 50).lines).toEqual(["Dita", "vicine"]);
    expect(fitted("Dita vicine", 300, 40, 50).lines).toEqual(["Dita vicine"]);
    expect(fitted("Punteggiatura", 50, 300, 50).lines).toEqual(["Punteggiatura"]);
    // It could not be smaller: with a line less, the first one would be cut.
    expect(fitted("Sentences with apostrophes", 103, 224, 33).lines).toHaveLength(3);
  });

  it("has room below for a short line, not for one that would leave the window", () => {
    expect(last("Trattini", "unità 6", 168, 1).whole).toBe(true);
    expect(last("Il punto e la virgola", "Punteggiatura", 168, 1).whole).toBe(false);
    expect(last("Il punto e la virgola", "Punteggiatura", 328, 1).whole).toBe(true);
    // Both left a window of 1440 pixels by some letters.
    expect(last("Il punto e la virgola", "Punteggiatura", 215, 1.11).whole).toBe(false);
    expect(last("R e U", "Riga sopra", 138, 1.11).whole).toBe(false);
  });

  it("leaves no word out, and stays inside its box", () => {
    const { lines, size } = fitted("Frasi con tutte le lettere", 170, 90, 50);
    expect(lines.join(" ")).toBe("Frasi con tutte le lettere");
    expect(lines.length * size).toBeLessThan(90);
  });
});

it("curves the apostrophes of the names", () => {
  expect(named({ it: "Una mano, poi l'altra" })).toBe("Una mano, poi l’altra");
});

it("offers the long exercise for two days in a row, not for one", () => {
  const streak = { days: 0, longest: 9, today: false, pauses: 0, week: [] };
  const lost = (days: number) => ({ ...streak, repair: { day: "2026-12-24", days } });
  expect(repairOf(streak)).toBeUndefined();
  expect(repairOf(lost(1))).toBeUndefined();
  expect(repairOf(lost(2))).toEqual({ day: "2026-12-24", days: 2 });
});

it("breaks a long name in two lines, where they are most alike", () => {
  expect(widestOfTwo("Parentesi")).toBe(9);
  expect(widestOfTwo("Le 500 parole più usate, di corsa")).toBe("Le 500 parole più".length);
  expect(widestOfTwo("Punteggiatura, apostrofi")).toBe("Punteggiatura,".length);
  expect(widestOfTwo("Donaudampfschifffahrt")).toBeGreaterThan("Donaudampfschifffahrt".length);
  // Its second line is as wide as ten letters.
  expect(widestOfTwo("Full stop and comma")).toBe(10);
});

it("goes on after the path in the branch that is open, or with the choice of one", () => {
  const branch = { id: "it.typing", names: { it: "Dattilografia" }, units: [] };
  const course = { language: "it", version: 1, sections: [], units: [], branches: [branch] };
  expect(afterPath({ course, finished: true }, { it: "it.typing" })).toBe("Dattilografia");
  expect(afterPath({ course, finished: true }, {})).toBe("Scegli un ramo");
  expect(afterPath({ course, finished: false }, {})).toBeUndefined();
});

it("the stars of a unit are out of all those that somebody can win there", () => {
  const stops = [
    stop("a", "done", { stars: 3 }),
    stop("b", "done", { stars: 1 }),
    stop("c", "now", { stop: { id: "c", kind: "hard", minutes: 3 }, stars: 2 }),
  ];
  expect(starsIn(stops)).toEqual({ won: 4, all: 6 });
});
