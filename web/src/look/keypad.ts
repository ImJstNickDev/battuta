/** The digits on the right of a big keyboard, for one hand alone. `Keypad.svelte` draws it. */
import type { Finger } from "../learn/layouts";
import { type Curve, reach, restOf } from "./hands";
import type { Point } from "./stairs";

export const isDigit = (key: string | undefined): key is string => /^\d$/u.test(key ?? "");

/** The index has 1, 4 and 7, the two beside it the columns that follow, the thumb the 0. */
export const padFinger = (key: string): Finger =>
  key === "0" ? 5 : key === "\n" ? 9 : (([8, 6, 7] as const)[Number(key) % 3] ?? 6);

const U = 68;
const columnOf = (finger: Finger) => restOf(finger)[3][0];

/** The hand rests on 4, 5 and 6. */
export function padPlace(key: string): Point {
  const finger = padFinger(key);
  // Beside the index, not behind it.
  if (key === "0") return [columnOf(6) - 44, 2 * U];
  if (key === "\n") return [columnOf(finger), U];
  return [columnOf(finger), (2 - Math.ceil(Number(key) / 3)) * U];
}

/** Digits that would lie on the finger that strikes, and look like more to press. */
export const underneath = (press: string): string =>
  isDigit(press) && press !== "0"
    ? [3, 6]
        .map((down) => Number(press) - down)
        .filter((digit) => digit > 0)
        .join("")
    : "";

/** The way of a finger to its key. The thumb always lies on the 0. */
export const padReach = (key: string): Curve => reach(padFinger(key), padPlace(key));
