import { describe, expect, test } from "vitest";
import { ITEMS } from "../../game/shop";
import { heard, made, RATE, type Samples } from "./synth";
import { mistake, phrase, STEP, STRIKE, VOICES, walk } from "./voices";

const names = Object.keys(VOICES);

function strikes(name: string): Samples[] {
  const { letters, spaces, seconds, line } = VOICES[name]!;
  const sounds = [...letters, ...spaces].map((draw) => made(seconds, STRIKE, draw));
  return line ? [...sounds, made(1.1, STRIKE, line)] : sounds;
}

/** Everything typed with a voice, one strike after the other. */
function typed(name: string, gap: number): Samples {
  const sounds = strikes(name);
  const out = new Float32Array(Math.ceil((60 * gap + 1.2) * RATE));
  for (let key = 0; key < 60; key++) {
    const start = Math.round(key * gap * RATE);
    sounds[key % sounds.length]!.forEach((sample, index) => (out[start + index]! += sample));
  }
  return out;
}

const peakOf = (sound: Samples) => sound.reduce((most, one) => Math.max(most, Math.abs(one)), 0);
/** In LUFS, over a number of seconds. */
const loudness = (sound: Samples, seconds: number) =>
  -0.691 + 10 * Math.log10(heard(sound) / seconds);

test("the scale for loudness is the one of the standard", () => {
  // ITU-R BS.1770: a sine of 997 Hz at full scale is 3.01 below zero.
  const sine = Float32Array.from({ length: 10 * RATE }, (_, index) =>
    Math.sin((2 * Math.PI * 997 * index) / RATE),
  );
  expect(loudness(sine, 10)).toBeCloseTo(-3.01, 1);
});

test("every voice of the shop has its sounds", () => {
  const sold = ITEMS.filter(({ slot }) => slot === "voice").map(({ id }) => id);
  expect(names.toSorted()).toEqual(["plain", ...sold].toSorted());
});

describe.each(names)("%s", (name) => {
  test("is as loud as the others, and never too loud", () => {
    expect(Math.abs(loudness(typed(name, 0.18), 60 * 0.18) + 28)).toBeLessThan(1);
    // A very quick hand: sounds lie on top of each other.
    expect(peakOf(typed(name, 0.05))).toBeLessThan(1);
  });

  test("is heard as the key goes down, and ends in silence", () => {
    for (const sound of strikes(name)) {
      const loud = peakOf(sound) / 4;
      expect(sound.findIndex((one) => Math.abs(one) > loud) / RATE).toBeLessThan(0.004);
      expect(Math.abs(sound.at(-1)!)).toBeLessThan(0.001);
    }
  });
});

test("the same letter never sounds twice in a row", () => {
  let state = 7;
  const next = walk(() => (state = (state * 48_271) % 2_147_483_647) / 2_147_483_647);
  for (const count of [2, 5, 10]) {
    let last = next(count);
    const met = new Set<number>();
    for (let key = 0; key < 300; key++) {
      const now = next(count);
      expect(now).not.toBe(last);
      met.add(now);
      last = now;
    }
    expect(met.size).toBe(count);
  }
});

test("a mistake is low and short", () => {
  const sound = mistake();
  expect(sound.length / RATE).toBeLessThan(0.15);
  const crossings = sound.filter((one, index) => one >= 0 !== (sound[index - 1] ?? 0) >= 0).length;
  expect(crossings / 2 / (sound.length / RATE)).toBeLessThan(300);
});

/** Something begins at a step: its first tenth of a second is louder than the tenth before it. */
const begins = (sound: Samples, step: number) => {
  const at = Math.round(step * STEP * RATE);
  const tenth = 0.1 * RATE;
  return (
    heard(sound.subarray(at, at + tenth)) > 2 * heard(sound.subarray(Math.max(0, at - tenth), at))
  );
};

test("as many notes as stars, each on its jump", () => {
  const steps = [0, 1, 2, 3];
  expect(steps.map((step) => begins(phrase("one"), step))).toEqual([true, false, false, false]);
  expect(steps.map((step) => begins(phrase("two"), step))).toEqual([true, true, false, false]);
  expect(steps.map((step) => begins(phrase("three"), step))).toEqual([true, true, true, true]);
  for (const name of ["one", "two", "three", "level", "rank"] as const) {
    expect(peakOf(phrase(name))).toBeLessThan(0.9);
  }
});
