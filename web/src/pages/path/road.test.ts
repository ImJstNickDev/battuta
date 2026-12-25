import { describe, expect, it } from "vitest";
import { LEAN, type Stage } from "../../look/stairs";
import { bendTo, type Key, keysOf, scrollOf, topOf } from "./road";

const DESKTOP: Stage = { width: 1440, height: 900, margin: 63, d: 1.11 };
const WINDOWS: Record<string, Stage> = {
  desktop: DESKTOP,
  low: { width: 1280, height: 640, margin: 56, d: 0.79 },
  phone: { width: 390, height: 844, margin: 20, d: 0.72 },
  tablet: { width: 820, height: 1180, margin: 36, d: 0.72 },
  huge: { width: 2560, height: 1440, margin: 112, d: 1.6 },
};

/** Where a leaning edge would meet the lower edge of the window. */
const footOf = (x: number, y: number, { height }: Stage) => x + LEAN * (height - y);

/** Room between two keys: from one leaning edge to the next, or from one row to the other. */
const between = (one: Key, next: Key, stage: Stage) =>
  Math.max(
    footOf(next.x, next.y, stage) - footOf(one.x + one.width, one.y, stage),
    next.y - next.height - one.y,
    one.y - one.height - next.y,
  );

describe.each(Object.entries(WINDOWS))("the road in a %s window", (_, stage) => {
  it.each([
    [8, 0, -1],
    [12, 5, -1],
    [13, 10, 11],
    [12, -1, 10],
  ])("keeps %i keys apart and in the window, at %i", (count, here, aside) => {
    const keys = keysOf(count, here, stage, aside);
    expect(keys).toHaveLength(count);
    for (const [index, key] of keys.entries()) {
      expect(key.y).toBeLessThan(stage.height);
      expect(key.y - key.height).toBeGreaterThan(0);
      for (const next of keys.slice(index + 1)) {
        expect(between(key, next, stage)).toBeGreaterThan(15);
      }
    }
  });

  it("shows the whole key to press, whichever it is", () => {
    for (let here = 0; here < 11; here++) {
      const key = keysOf(12, here, stage)[here];
      if (!key) throw new Error("no key");
      const left = scrollOf(key, stage);
      expect(key.x - LEAN * key.height - left).toBeGreaterThanOrEqual(stage.margin - 1);
      expect(key.x + key.width - left).toBeLessThanOrEqual(stage.width);
      expect(topOf(key)[0] - left).toBeGreaterThan(0);
    }
  });
});

it.each(Object.values(WINDOWS))("crosses the large key, and never goes over it", (stage) => {
  for (let here = 0; here < 11; here++) {
    const key = keysOf(12, here, stage)[here];
    expect(key && key.way[1] - (key.y - key.height)).toBeGreaterThan(38 * stage.d);
    expect(key && key.y - key.way[1]).toBeGreaterThan(38 * stage.d);
  }
});

it("passes below the key that stands aside", () => {
  const extra = keysOf(13, 5, DESKTOP, 11)[11];
  expect(extra && extra.way[1] - extra.y).toBeGreaterThan(15 * DESKTOP.d);
});

it("ends a bend where the next one begins", () => {
  expect(bendTo([0, 10], [100, 50]).end).toEqual([100, 50]);
  expect(bendTo([0, 10], [100, 50], 0.5).end).toEqual([50, 30]);
});
