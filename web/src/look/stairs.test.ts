import { expect, it } from "vitest";
import { stairs } from "./stairs";

const STAGE = { width: 1440, height: 828, margin: 64, d: 1 };

const box = (left: number, right: number, top: number, bottom: number) => ({
  left,
  right,
  top: top - STAGE.height,
  bottom: bottom - STAGE.height,
});

it("neither the ball nor its way touches the words that lie over the steps", () => {
  // The ball would stand on the last line, 270 pixels from the top.
  const words = [box(64, 1100, 12, 80), box(64, 1000, 240, 270)];
  const [free, below] = [undefined, words].map(
    (over) => stairs(9, 7, { ...STAGE, ...(over && { words: over }) }, 330)[7]?.height ?? 0,
  );
  expect(free).toBeGreaterThan(STAGE.height - 270 - 104);
  expect(below).toBeLessThan(STAGE.height - 270 - 104);
});

it("where there are words the steps go up later", () => {
  // The button of a unit that is behind.
  const words = [box(64, 600, 230, 300)];
  const [even, later] = [stairs(9, -1, STAGE), stairs(9, -1, { ...STAGE, words })];
  expect(later[4]?.height).toBeLessThan(even[4]?.height ?? 0);
  expect(later[8]?.height).toBeCloseTo(even[8]?.height ?? 0);
  // Words on the other side change nothing.
  expect(stairs(9, -1, { ...STAGE, words: [box(64, 300, 12, 80)] })).toEqual(even);
});

it("what is written on the step comes before what is written over it", () => {
  const step = stairs(9, 7, { ...STAGE, words: [box(0, 1440, 0, 700)] }, 330)[7];
  expect(step?.height).toBeGreaterThanOrEqual(329);
});

it("letters spaced by the person make the step with the button taller, never above the window", () => {
  const stage = { ...STAGE, height: 640 };
  const heightOf = (spaced: number) => stairs(9, 4, { ...stage, spaced })[4]?.height ?? 0;
  expect(heightOf(0.12)).toBeGreaterThan(heightOf(0));
  expect(heightOf(0.2)).toBeLessThan(stage.height);
});
