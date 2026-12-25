import { expect, it } from "vitest";
import { stairs } from "./stairs";

const STAGE = { width: 1440, height: 828, margin: 64, d: 1 };

it("the ball stays below the words that lie over the steps", () => {
  const told = 270;
  const [free, below] = [undefined, told].map(
    (height) => stairs(9, 7, { ...STAGE, ...(height && { told: height }) }, 330)[7]?.height ?? 0,
  );
  expect(free).toBeGreaterThan(STAGE.height - told - 104);
  expect(below).toBeLessThan(STAGE.height - told - 104);
});

it("what is written on the step comes before what is written over it", () => {
  const step = stairs(9, 7, { ...STAGE, told: 700 }, 330)[7];
  expect(step?.height).toBeGreaterThanOrEqual(329);
});

it("letters spaced by the person make the step with the button taller, never above the window", () => {
  const stage = { ...STAGE, height: 640 };
  const heightOf = (spaced: number) => stairs(9, 4, { ...stage, spaced })[4]?.height ?? 0;
  expect(heightOf(0.12)).toBeGreaterThan(heightOf(0));
  expect(heightOf(0.2)).toBeLessThan(stage.height);
});
