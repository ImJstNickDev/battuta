import type { Stroke } from "../model";

/**
 * Steps of the coarse clocks of key events, in milliseconds. Firefox counts 64 of them a second on
 * Windows; when it resists fingerprinting, 60, and 10 in older versions. docs/research/latency.md
 * tells how they were found (E4-firefox-windows).
 */
const COARSE = [100, 1000 / 60, 1000 / 64];
/** Keyboards and the other browsers do not go below it. */
const FINE = 1;
/** Pauses needed before a clock is called coarse. By chance ten fit about once in a billion. */
const ENOUGH = 10;

/**
 * How coarse the clock of this browser is, in milliseconds. The key log itself tells, so nothing
 * has to be measured while somebody waits to type. Under a grain of a few milliseconds, rhythm
 * and time down mean something; above it, they do not.
 */
export function grainOf(strokes: readonly Stroke[]): number {
  const pauses = strokes
    .slice(1)
    .map(({ at }, index) => at - (strokes[index]?.at ?? 0))
    .filter((pause) => pause > 0);
  if (pauses.length < ENOUGH) return FINE;
  const step = COARSE.find((coarse) =>
    pauses.every((pause) => Math.abs(pause - Math.round(pause / coarse) * coarse) <= FINE),
  );
  return step === undefined ? FINE : Math.round(step * 10) / 10;
}

let known: number | undefined;

/** The same, remembered: a short text says nothing, but the one before may have told. */
export function clockGrain(strokes: readonly Stroke[]): number {
  if (known === undefined && strokes.length > 2 * ENOUGH) known = grainOf(strokes);
  return known ?? grainOf(strokes);
}
