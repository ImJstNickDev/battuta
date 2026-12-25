import { expect, test } from "vitest";
import { loadCourse } from "../../learn/content";
import { run } from "./fixtures";
import { kindIn } from "./kinds";

test("a run keeps its kind when the course has changed since", async () => {
  const course = await loadCourse("it");
  const kindOf = kindIn(course);
  const score = { version: 1, typed: 99, right: 99, kept: 99, time: 60_000 } as const;
  const rain = course.units.flatMap(({ stops }) => stops).find(({ kind }) => kind === "rain");
  const place = `stop:${rain?.id}`;
  expect(kindOf(run({ place, score: { ...score, words: { taken: 9, all: 9 } } }))).toBe("games");
  // There were words here, and there is a game now.
  expect(kindOf(run({ place, score }))).toBe("keys");
  expect(kindOf(run({ place: "stop:it.gone.3", score }))).toBe("keys");
  expect(kindOf(run({ place: "text:mine", score }))).toBe("text");
});
