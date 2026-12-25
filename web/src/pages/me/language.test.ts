import { expect, test } from "vitest";
import { pathOf } from "../../learn/path";
import { smallCourse } from "../../learn/testing";
import type { Event } from "../../model";
import { knownOf } from "./language";

/** The units of the small course teach `fj`, `dk`, `sl`, `a`, a movement, `gh`, some words, `ei`. */
const course = smallCourse("it");
const at = (unit: number) => {
  const start: Event = {
    id: "start",
    at: 0,
    day: "2026-12-25",
    kind: "start",
    data: { language: "it", unit: `it.${unit}` },
  };
  return pathOf(course, [], [start]);
};
const words = ["la", "gli", "sala", "alla", "zia"];

test("counts the words that need no key still to come", () => {
  expect(knownOf(words, at(1))).toMatchObject({ words: 0, next: { keys: ["a"], words: 3 } });
  expect(knownOf(words, at(5))).toEqual({
    words: 3,
    all: 5,
    hundreds: [3],
    missing: ["gli", "zia"],
    // A unit whose keys are in none of these words says nothing.
    next: { keys: ["e", "i"], words: 4 },
  });
});
