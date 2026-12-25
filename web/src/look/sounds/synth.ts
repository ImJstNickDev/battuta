/** Three ways to make a sound out of numbers. Nothing here knows the browser. */

/** Samples a second. Browsers adapt it to the speakers by themselves. */
export const RATE = 48_000;

export type Samples = Float32Array;

interface Sound {
  /** Seconds from the beginning. */
  readonly at?: number;
  readonly hertz: number;
  readonly gain?: number;
}

/** Something struck once, that rings and dies away. */
export function ring(
  out: Samples,
  {
    at = 0,
    hertz,
    gain = 1,
    fade,
    rise = 0.0005,
  }: Sound & {
    /** Seconds until it is 60 dB softer. */
    readonly fade: number;
    /** Seconds to be there: a soft hand takes longer. */
    readonly rise?: number;
  },
): void {
  const turn = (2 * Math.PI * hertz) / RATE;
  const keep = 10 ** (-3 / (fade * RATE));
  // Every sample comes from the two before it: a hundred times lighter than a sine for each.
  const again = 2 * keep * Math.cos(turn);
  const less = keep * keep;
  let before = 0;
  let now = gain * keep * Math.sin(turn);
  const start = Math.round(at * RATE);
  const end = Math.min(out.length, start + Math.ceil(1.2 * fade * RATE));
  for (let index = start; index < end; index++) {
    out[index]! += now * Math.min(1, (index - start) / (rise * RATE));
    const next = again * now - less * before;
    before = now;
    now = next;
  }
}

/** Something held for a while, with round edges, that can slide to another height. */
export function hold(
  out: Samples,
  {
    at = 0,
    hertz,
    to = hertz,
    gain = 1,
    length,
    rise = 0.004,
    fall = 0.012,
  }: Sound & {
    readonly to?: number;
    readonly length: number;
    readonly rise?: number;
    readonly fall?: number;
  },
): void {
  const start = Math.round(at * RATE);
  const count = Math.min(out.length - start, Math.round(length * RATE));
  const slide = (to / hertz) ** (1 / count);
  let turn = (2 * Math.PI * hertz) / RATE;
  let angle = 0;
  for (let index = 0; index < count; index++) {
    const edge = Math.min(1, index / (rise * RATE), (count - index) / (fall * RATE));
    out[start + index]! += gain * Math.sin(angle) * edge * edge * (3 - 2 * edge);
    angle += turn;
    turn *= slide;
  }
}

/** Something that touches or scrapes: noise around a height, wide or narrow. */
export function brush(
  out: Samples,
  {
    at = 0,
    hertz,
    gain = 1,
    fade,
    width,
    seed,
  }: Sound & {
    readonly fade: number;
    /** Hertz around it. */
    readonly width: number;
    /** The same one gives the same noise. */
    readonly seed: number;
  },
): void {
  const keep = Math.exp((-Math.PI * width) / RATE);
  const again = 2 * keep * Math.cos((2 * Math.PI * hertz) / RATE);
  const less = keep * keep;
  const softer = 10 ** (-3 / (fade * RATE));
  let before = 0;
  let now = 0;
  let strength = gain * (1 - keep);
  let state = seed * 7919 + 1;
  const start = Math.round(at * RATE);
  const end = Math.min(out.length, start + Math.ceil(1.2 * fade * RATE));
  for (let index = start; index < end; index++) {
    state = (state * 48_271) % 2_147_483_647;
    const noise = (state / 1_073_741_824 - 1) * strength;
    const next = again * now - less * before + noise;
    before = now;
    now = next;
    out[index]! += now;
    strength *= softer;
  }
}

/**
 * How much of a sound the ear gets: its energy, after the filter of ITU-R BS.1770, that takes away
 * the lowest notes and lifts the high ones. For something shorter than a fifth of a second, twice
 * as long is as loud as twice as strong: that is what the sum says.
 */
export function heard(sound: Samples): number {
  let sum = 0;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  let z1 = 0;
  let z2 = 0;
  for (let index = 0; index < sound.length; index++) {
    const x = sound[index]!;
    const y =
      1.53512485958697 * x -
      2.69169618940638 * x1 +
      1.19839281085285 * x2 +
      1.69065929318241 * y1 -
      0.73248077421585 * y2;
    const z = y - 2 * y1 + y2 + 1.99004745483398 * z1 - 0.99007225036621 * z2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    z2 = z1;
    z1 = z;
    sum += z * z;
  }
  return sum / RATE;
}

/** A sound as loud as asked, that ends in silence, and no longer than it needs to be. */
export function made(seconds: number, loud: number, draw: (out: Samples) => void): Samples {
  const room = new Float32Array(Math.round(seconds * RATE));
  draw(room);
  const last = 0.01 * RATE;
  for (let left = 0; left < last; left++) room[room.length - 1 - left]! *= left / last;
  let end = room.length;
  while (Math.abs(room[end - 1] ?? 1) < 1e-5) end--;
  const out = room.subarray(0, end);
  const scale = Math.sqrt(loud / heard(out));
  for (let index = 0; index < end; index++) out[index]! *= scale;
  return out;
}
