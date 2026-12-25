import { expect, it } from "vitest";
import type { Stroke } from "../model";
import { clockGrain, grainOf } from "./clock";
import { pack, unpack } from "./log";
import { mess, randomFrom, textOf, timed } from "./typist";

const random = randomFrom(5);

const bytes = (packed: string) => atob(packed).length;

it("gives back exactly what it packed", async () => {
  const strokes: Stroke[] = mess(random, textOf(random, 4200), 0.05)
    .slice(0, 20_000)
    .map((key, index) => ({
      key,
      at: Math.round(index * 1873.7 + random() * 1000) / 10,
      hold: Math.round(random() * 3000) / 10,
    }));
  expect(strokes).toHaveLength(20_000);
  expect(await unpack(await pack(strokes))).toEqual(strokes);
});

it("keeps odd keys, and an empty log", async () => {
  const strokes = ["è", "\b", "\u007F", "\n", '"', "\\", "👍🏽"].map((key, at) => ({
    key,
    at,
    hold: 0,
  }));
  expect(await unpack(await pack(strokes))).toEqual(strokes);
  expect(await unpack(await pack([]))).toEqual([]);
});

it("takes three bytes a press at most", async () => {
  for (const presses of [600, 5000]) {
    const strokes = timed(
      random,
      mess(random, textOf(random, presses / 4), 0.03).slice(0, presses),
    );
    expect(strokes).toHaveLength(presses);
    expect(bytes(await pack(strokes)) / presses).toBeLessThan(3);
  }
});

it("refuses a broken log", async () => {
  await expect(unpack("AAAA")).rejects.toThrow();
});

it("sees how coarse the clock is", () => {
  const strokes = timed(random, mess(random, textOf(random, 20), 0.03), 1);
  const on = (step: number) =>
    strokes.map(({ key, at, hold }) => ({
      key,
      at: Math.round(Math.floor(at / step) * step),
      hold,
    }));
  expect(grainOf(on(1))).toBe(1);
  // What a keyboard does to the times is not the fault of the clock.
  expect(grainOf(on(8))).toBe(1);
  expect(grainOf(on(1000 / 64))).toBe(15.6);
  expect(grainOf(on(1000 / 60))).toBe(16.7);
  // A few presses fit any step.
  expect(grainOf(on(1000 / 64).slice(0, 5))).toBe(1);
  expect(clockGrain(on(1000 / 64))).toBe(15.6);
  expect(clockGrain(on(1000 / 64).slice(0, 5))).toBe(15.6);
});
