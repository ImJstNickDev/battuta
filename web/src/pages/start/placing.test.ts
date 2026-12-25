import { describe, expect, it } from "vitest";
import type { Score } from "../../model";
import { verdictOf } from "./placing";

/** Words a minute, and letters right out of 100. */
const line = (words: number, right: number): Score => ({
  version: 1,
  typed: 100,
  right,
  kept: 100,
  time: 6_000_000 / (5 * words),
});

describe("where the path begins", () => {
  it.each([
    ["slow", "somebody who looks for every letter", line(9, 98), undefined],
    ["slow", "somebody who strikes keys at random", line(70, 20), undefined],
    ["eyes", "somebody quick who gives up without looking", line(45, 96), undefined],
    ["eyes", "somebody quick who gets lost without looking", line(45, 96), line(40, 30)],
    ["eyes", "somebody quick who becomes slow without looking", line(45, 96), line(14, 95)],
    ["slips", "somebody who does not look, and makes mistakes", line(45, 85), line(44, 82)],
    ["ready", "somebody who does not look", line(45, 97), line(43, 96)],
  ] as const)("%s: %s", (verdict, _who, usual, covered) => {
    expect(verdictOf(usual, covered)).toBe(verdict);
  });
});
