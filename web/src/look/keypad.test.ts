import { expect, it } from "vitest";
import { padFinger, padPlace, underneath } from "./keypad";

it("gives each column of the keypad to its finger, and the 0 to the thumb", () => {
  const fingers = Array.from("1234567890\n", padFinger);
  expect(fingers).toEqual([6, 7, 8, 6, 7, 8, 6, 7, 8, 5, 9]);
});

it("puts 7, 8 and 9 above the fingers that rest, and 1, 2 and 3 below", () => {
  const rows = Array.from("123456789", (key) => padPlace(key)[1]);
  expect(rows).toEqual([68, 68, 68, 0, 0, 0, -68, -68, -68]);
});

it("hides what would lie on the finger that strikes", () => {
  expect(Array.from("7403\n", underneath)).toEqual(["41", "1", "", "", ""]);
});
