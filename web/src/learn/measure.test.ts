import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { layoutNamed } from "../metrics/fixtures";
import type { Run } from "../model";
import { readCourse } from "./course";
import { handOn, sortIn } from "./measure";

const CONTENT = new URL("../../../content/", import.meta.url);

const courseIn = (language: string) =>
  readCourse(
    JSON.parse(readFileSync(new URL(`languages/${language}/course.json`, CONTENT), "utf8")),
  );

const score = { version: 1, typed: 200, right: 200, kept: 200, time: 60_000 } as const;
const at = (place: string, more: Partial<Run> = {}) => ({
  place,
  glue: " " as const,
  score,
  ...more,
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
  for (const { stops } of course.branches.flatMap(({ units }) => units)) {
    for (const { id } of stops) expect(sort(at(`stop:${id}`)), id).not.toBe("text");
  }
  // The game gives the time.
  expect(sort(stop("it.fj", "echo"))).toBe("paced");
  expect(sort(stop("it.fj", "rain"))).toBe("paced");
  expect(sort(at("game:letters"))).toBe("paced");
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

it("knows the keys of a character", () => {
  const hand = handOn(layoutNamed("it-windows"));
  expect(hand("a")).toEqual([{ finger: 0, row: 2, lane: 0, shift: false, altGr: false }]);
  expect(hand("@")).toMatchObject([{ altGr: true }]);
  expect(hand("E")).toMatchObject([{ finger: 2, shift: true }]);
  expect(handOn(layoutNamed("us-intl-windows"))("é").length).toBeGreaterThan(0);
  expect(hand("漢")).toEqual([]);
});
