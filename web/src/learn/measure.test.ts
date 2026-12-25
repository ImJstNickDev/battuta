import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { layoutNamed } from "../metrics/fixtures";
import type { Run } from "../model";
import { readCourse } from "./course";
import { handOn, sortIn } from "./measure";

const CONTENT = new URL("../../../content/", import.meta.url);

const fileOf = (language: string) =>
  JSON.parse(readFileSync(new URL(`languages/${language}/course.json`, CONTENT), "utf8"));
const courseIn = (language: string) => readCourse(fileOf(language));

const score = { version: 1, typed: 200, right: 200, kept: 200, time: 60_000 } as const;
const at = (place: string, more: Partial<Run> = {}) => ({
  place,
  glue: " " as const,
  score,
  ...more,
});

it("gives the digits of the keypad to no finger of the top row", () => {
  const layout = layoutNamed("it-linux");
  expect(handOn(layout)("4")).toHaveLength(1);
  expect(handOn(layout, true)("4")).toEqual([]);
  expect(handOn(layout, true)("a")).toHaveLength(1);
});

it("does not take the lines about looking at the keys for the speed that somebody has", () => {
  const sort = sortIn(courseIn("it"));
  expect(sort(at("test:60s.sentences"))).toBe("text");
  expect(sort(at("start:it"))).toBe("practice");
  expect(sort(at("start:it.covered"))).toBe("practice");
  // Only version 0.9.0 made these.
  expect(sort(at("test:60s.sentences.covered"))).toBe("practice");
});

it("says what each run is good for", () => {
  const sort = sortIn(courseIn("it"));
  const course = courseIn("it");
  const stop = (unit: string, kind: string) => {
    const found = course.units
      .find(({ id }) => id === unit)
      ?.stops.find((one) => one.kind === kind);
    if (!found) throw new Error(`no ${kind} in ${unit}`);
    return at(`stop:${found.id}`);
  };
  expect(sort(stop("it.common-100", "words"))).toBe("text");
  expect(sort(stop("it.everyday", "challenge"))).toBe("text");
  expect(sort(at("test:60s"))).toBe("text");
  expect(sort(at("exam:1"))).toBe("text");
  // Half of the alphabet, harder words than usual, a hurry, code.
  expect(sort(stop("it.first", "words"))).toBe("practice");
  expect(sort(stop("it.doubles", "words"))).toBe("practice");
  expect(sort(stop("it.common-100", "sprint"))).toBe("practice");
  expect(sort(at("text:mine", { glue: "\n" }))).toBe("practice");
  expect(sort(at("stop:it.gone.3"))).toBe("practice");
  expect(sort(stop("it.fj", "keys"))).toBe("practice");
  const branches = course.branches.flatMap(({ units }) => units);
  const measured = branches.filter(({ stops }) =>
    stops.some(({ id }) => sort(at(`stop:${id}`)) === "text"),
  );
  // Whoever has finished the path goes on being measured, but not with code or tongue twisters.
  expect(measured.every(({ id }) => id.startsWith("it.typing."))).toBe(true);
  expect(measured.map(({ source }) => source)).toContain("sentences:everyday");
  expect(measured.filter(({ source }) => source?.includes("/long.txt"))).toHaveLength(8);
  // Rare words are harder than a page.
  expect(measured.some(({ source }) => source?.startsWith("words:"))).toBe(false);
  // The game gives the time.
  const words = { taken: 8, all: 10 };
  expect(sort({ ...stop("it.fj", "echo"), score: { ...score, words } })).toBe("paced");
  expect(sort(at("game:letters"))).toBe("paced");
  // The course has changed since: there was a game here, and there were words.
  expect(sort({ ...stop("it.common-100", "words"), score: { ...score, words } })).toBe("paced");
  expect(sort(stop("it.fj", "rain"))).toBe("practice");
});

it("has texts to compare in every language", () => {
  for (const language of ["it", "en"]) {
    const course = courseIn(language);
    const sort = sortIn(course);
    const texts = course.units.filter((unit) =>
      unit.stops.some(({ id }) => sort(at(`stop:${id}`)) === "text"),
    );
    expect(texts.length, language).toBeGreaterThan(5);
    expect(texts.every(({ group }) => !group.endsWith(".home"))).toBe(true);
  }
});

/** The Cyrillic letter that stands at the same place of its alphabet. */
const other = (key: string) =>
  /^[a-z]$/u.test(key) ? String.fromCodePoint((key.codePointAt(0) ?? 0) - 0x61 + 0x430) : key;

it("waits for the whole of another alphabet too", () => {
  const file = fileOf("it");
  for (const section of file.sections)
    for (const unit of section.units) unit.keys = unit.keys?.map(other);
  const course = readCourse(file);
  const first = course.units.find(({ id }) => id === "it.first");
  const stop = first?.stops.find(({ kind }) => kind === "words");
  expect(first?.known).toContain("а");
  expect(sortIn(course)(at(`stop:${stop?.id}`))).toBe("practice");
});

it("knows the keys of a character", () => {
  const hand = handOn(layoutNamed("it-windows"));
  expect(hand("a")).toEqual([{ finger: 0, row: 2, lane: 0, shift: false, altGr: false }]);
  expect(hand("@")).toMatchObject([{ altGr: true }]);
  expect(hand("E")).toMatchObject([{ finger: 2, shift: true }]);
  expect(handOn(layoutNamed("us-intl-windows"))("é").length).toBeGreaterThan(0);
  expect(hand("漢")).toEqual([]);
});
