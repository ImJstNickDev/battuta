import { describe, expect, it } from "vitest";
import type { Book } from "../../learn/books";
import type { StopState, Unit } from "../../learn/types";
import { overwriteGetLocale } from "../../paraglide/runtime";
import { chaptersOf, fitted, lasting, named, rowOf, weekday, widestOfTwo } from "./items";

overwriteGetLocale(() => "it");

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

const row = (state: "done" | "now" | "later", stops: readonly StopState[]) =>
  rowOf({ stateOf: () => state, stopsOf: () => stops }, UNIT, PRIZE);

const book = (count: number): Book => ({
  id: "it/x",
  title: "",
  author: "",
  chapters: Array.from({ length: count }, (_, index) => ({
    title: `Capitolo ${index + 1} - T`,
    paragraphs: [],
    count: 0,
    letters: 0,
  })),
});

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

describe("the chapters of a book", () => {
  it("shows a few of them around the open one, and how many are left", () => {
    const { items, here, prize } = chaptersOf(book(36), 12, "", "book:it.x.0.0");
    expect(items[here]).toMatchObject({ name: "Capitolo 13", task: "T", place: "book:it.x.0.0" });
    expect(items.filter(({ place }) => place)).toHaveLength(1);
    expect(items.at(-1)?.name).toBe("Capitolo 18");
    expect(prize.name).toBe("ancora 18 capitoli");
  });

  it("has nothing to type once it is over", () => {
    const { items, here, prize } = chaptersOf(book(4), 3, "");
    expect(here).toBe(-1);
    expect(items.every(({ state }) => state === "done")).toBe(true);
    expect(prize.name).toBe("Fine del libro");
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

it("breaks a long name in two lines, where they are most alike", () => {
  expect(widestOfTwo("Parentesi")).toBe(9);
  expect(widestOfTwo("Le 500 parole più usate, di corsa")).toBe("Le 500 parole più".length);
  expect(widestOfTwo("Punteggiatura, apostrofi")).toBe("Punteggiatura,".length);
  expect(widestOfTwo("Donaudampfschifffahrt")).toBe("Donaudampfschifffahrt".length);
});
