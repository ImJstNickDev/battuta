import { expect, it } from "vitest";
import { FINGERS, isThumb } from "../learn/layouts";
import { PAD_KEYS, padFinger, padOf, underneath } from "./keypad";

const all = {};
const fingersOf = (out: number[], keys = "1234567890\n") =>
  Array.from(keys, (key) => padFinger({ out }, key));

it("gives each column of the keypad to its finger, and the 0 to the thumb", () => {
  expect(fingersOf([])).toEqual([6, 7, 8, 6, 7, 8, 6, 7, 8, 5, 9]);
});

it("puts 7, 8 and 9 above the fingers that rest, and 1, 2 and 3 below", () => {
  const rows = Array.from("123456789", (key) => padOf(all).place(key)[1]);
  expect(rows).toEqual([68, 68, 68, 0, 0, 0, -68, -68, -68]);
});

it("hides what would lie on the finger that strikes", () => {
  expect(Array.from("7403\n", (key) => underneath(padOf(all), key))).toEqual([
    "14",
    "1",
    "",
    "",
    "",
  ]);
});

it("gives the keys of a finger that is not used to the one beside it", () => {
  expect(fingersOf([5])).toEqual([6, 7, 8, 6, 7, 8, 6, 7, 8, 6, 9]);
  expect(fingersOf([7])).toEqual([6, 6, 8, 6, 6, 8, 6, 6, 8, 5, 9]);
  expect(fingersOf([6, 9])).toEqual([7, 7, 8, 7, 7, 8, 7, 7, 8, 5, 8]);
  // The right hand has it as long as it has a finger.
  expect(fingersOf([6, 7, 8], "10")).toEqual([9, 5]);
});

it("is for the left hand of whoever has no other", () => {
  const right = [6, 7, 8, 9];
  expect(fingersOf(right)).toEqual([1, 2, 3, 1, 2, 3, 1, 2, 3, 0, 4]);
  expect(fingersOf([0, 4, ...right])).toEqual([1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 3]);
});

it("reaches every key with a finger that is there, and hides no key to press", () => {
  for (const one of FINGERS)
    for (const other of FINGERS)
      for (const out of [
        [one, other],
        [one, 0, 1, 2, 3],
        [one, 6, 7, 8, 9],
      ]) {
        if (
          [1, 2, 3, 0].every((n) => out.includes(n)) &&
          [6, 7, 8, 9].every((n) => out.includes(n))
        )
          continue;
        const pad = padOf({ out });
        for (const key of PAD_KEYS) {
          const finger = padFinger({ out }, key);
          expect(pad.hand.fingers.has(finger), `${out.join()} ${key}`).toBe(true);
          const [x, y] = pad.reach(key)[3];
          expect([Math.round(x + pad.move(key)), y]).toEqual(pad.place(key).map(Math.round));
          expect(isThumb(finger) && /[1-9]/u.test(key)).toBe(false);
          expect(underneath(pad, key)).not.toContain(key);
        }
      }
});
