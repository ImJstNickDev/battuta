import { expect, test } from "vitest";
import { accuracyOf, figureOf, partsOf, speedOf } from "./model";

test("a place has a kind and its parts", () => {
  expect(partsOf("stop:it.fj.3")).toEqual(["stop", "it", "fj", "3"]);
  expect(partsOf("repair:2026-12-24")).toEqual(["repair", "2026-12-24"]);
  expect(partsOf("start")).toEqual(["start"]);
});

test("100 is a text without mistakes", () => {
  const score = { version: 1, typed: 300, right: 299, kept: 300, time: 60_000 } as const;
  expect(accuracyOf(score)).toBe(99);
  expect(accuracyOf({ ...score, right: 300 })).toBe(100);
  expect(speedOf(score)).toBe(300);
});

test("a speed that is not enough never looks as if it was", () => {
  expect(figureOf(279.5, "words")).toBe(55);
  expect(figureOf(280, "words")).toBe(56);
  expect(figureOf(279.5, "letters")).toBe(279);
});
