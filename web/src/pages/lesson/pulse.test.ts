import { describe, expect, it } from "vitest";
import { Pulse } from "./pulse";

/** Types a letter every so many milliseconds, and counts those on time. */
function type(pulse: Pulse, letters: number, every: number, from = 0): number {
  let taken = 0;
  for (let letter = 1; letter <= letters; letter++)
    if (pulse.strike(from + letter * every)) taken += 1;
  return taken;
}

describe("the beat", () => {
  it("goes a little slower than the hands do as a rule", () => {
    expect(new Pulse(120).period).toBe(675);
    expect(new Pulse(5).period).toBe(2400);
    expect(new Pulse(2000).period).toBe(260);
  });

  it("follows whoever is steady, faster or slower than it", () => {
    for (const every of [520, 800]) {
      const pulse = new Pulse(120);
      pulse.begin(0);
      type(pulse, 40, every);
      expect(Math.abs(pulse.period - every)).toBeLessThan(25);
      expect(type(pulse, 20, every, 40 * every)).toBe(20);
    }
  });

  it("finds the tempo of somebody in the first letters, even when it is far from the usual one", () => {
    for (const every of [420, 675, 1100, 2000]) {
      const pulse = new Pulse(120);
      pulse.begin(0);
      expect(type(pulse, 50, every)).toBeGreaterThanOrEqual(46);
    }
  });

  it("forgives a small slip in time, and not a letter between two beats", () => {
    const pulse = new Pulse(120);
    pulse.begin(0);
    expect(pulse.strike(675 + 130)).toBe(true);
    expect(pulse.strike(pulse.beat + 1.5 * pulse.period)).toBe(false);
  });

  it("waits for whoever looks for a key, and a later beat is as good", () => {
    const pulse = new Pulse(120);
    pulse.begin(0);
    expect(pulse.strike(3 * 675)).toBe(true);
    expect(pulse.period).toBeGreaterThan(675);
  });
});
