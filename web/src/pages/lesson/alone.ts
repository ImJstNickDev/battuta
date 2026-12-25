import type { Stroke } from "../../model";

/** Seconds that a rain lasts. */
export const RAIN = 60;

/**
 * The clock has ended a text that somebody left alone: hardly any strokes, and none in the second
 * half. Whoever types very slowly is there until the end.
 */
export function leftAlone(strokes: readonly Stroke[], seconds: number): boolean {
  const last = strokes.at(-1)?.at ?? 0;
  return strokes.length < 10 && last < (1000 * seconds) / 2;
}
