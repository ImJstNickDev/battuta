import { expect, it } from "vitest";
import { isLeft, lastDayOf, turnOf } from "./turns";

it("changes turn every second Monday", () => {
  const turn = turnOf("2026-12-25");
  expect(lastDayOf(turn)).toBe("2027-01-03");
  expect(turnOf("2027-01-03")).toBe(turn);
  expect(turnOf("2027-01-04")).toBe(turn + 1);
});

it("leaves half of the pairs without exercises, and another half the next time", () => {
  const letters = Array.from("abcdefghijklmnopqrstuvwxyz ");
  const pairs = letters.flatMap((one) => letters.map((other) => one + other));
  const left = (turn: number) => pairs.filter((pair) => isLeft(pair, turn));
  expect(left(3).length / pairs.length).toBeCloseTo(0.5, 1);
  const again = left(4).filter((pair) => isLeft(pair, 3));
  expect(again.length / left(4).length).toBeCloseTo(0.5, 1);
});
