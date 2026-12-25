/** Where the keys of the road stand, and the road that winds through them. */
import { LEAN, type Point, type Stage } from "../../look/stairs";

/** A leaning key: `x` is its left foot, `y` its lower edge. */
export interface Key {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Where the road passes. */
  readonly way: Point;
}

/** In design pixels: the space beside the large key, and between two others. */
const [GAP, NEAR] = [64, 26];
/** How far the two rows are apart, as a share of the height. */
const RISE = 0.27;

/**
 * The keys of a row, and last the one of what comes next. They stand in two rows, one key low and
 * the next one high, so that the road has to wind. `here` is the large one, or -1. `aside` stands
 * above the road, which goes past it.
 */
export function keysOf(count: number, here: number, stage: Stage, aside = -1): Key[] {
  const { width, height, margin, d } = stage;
  const need = 330 * (0.72 * d + 0.28) + (width < 480 ? 40 : 0);
  const large = {
    width: Math.min(Math.max(330, 460 * d), width - 1.5 * margin - LEAN * need),
    height: need,
  };
  const small = { width: Math.max(128, 176 * d), height: Math.max(84, 112 * d) };
  const prize = { width: Math.max(200, 330 * d), height: Math.max(112, 150 * d) };
  const base = height - 32 * d;
  const low = base - prize.height / 2;
  const high = low - Math.min(RISE * height, 0.85 * need);

  const keys: Key[] = [];
  for (let index = 0; index < count; index++) {
    const size = index === here ? large : index === count - 1 ? prize : small;
    const up = index % 2 === 1;
    // Beside the road, the way goes on along the lower row. It crosses the large one in its middle.
    const way = index === here ? base - need / 2 : up && index !== aside ? high : low;
    // The large one reaches down to the edge in both rows: above it there are words.
    const y = index === here ? base : (up || index === aside ? high : low) + size.height / 2;
    const before = keys[index - 1];
    let x = margin + LEAN * size.height;
    if (before && (index === here || index - 1 === here)) {
      // Along the lower edge of the window: leaning edges stay as far apart at any height.
      const foot = before.x + LEAN * (base - before.y) + before.width;
      x = foot + GAP * d - LEAN * (base - y);
    } else if (before) {
      // From the middle of a key to the next, whatever the two rows lean.
      const middle = before.x + (before.width - LEAN * before.height) / 2;
      const stride = (before.width + size.width) / 2 + (index === aside ? GAP : NEAR) * d;
      x = middle + stride - (size.width - LEAN * size.height) / 2;
    }
    keys.push({ ...size, x, y, way: [x + size.width / 2 - LEAN * (y - way), way] });
  }
  return keys;
}

/** The point of its upper edge where the metronome stands. */
export const topOf = ({ x, y, width, height }: Key): Point => [
  x + width / 2 - LEAN * height,
  y - height,
];

const between = (from: number, to: number, share: number) => from + (to - from) * share;

export const mixed = (from: readonly Key[], to: readonly Key[], share: number): Key[] =>
  to.map((key, index) => {
    const start = from[index] ?? key;
    return {
      x: between(start.x, key.x, share),
      y: between(start.y, key.y, share),
      width: between(start.width, key.width, share),
      height: between(start.height, key.height, share),
      way: along(start.way, key.way, share),
    };
  });

export const along = ([ax, ay]: Point, [bx, by]: Point, share: number): Point => [
  between(ax, bx, share),
  between(ay, by, share),
];

/** The bend between two points begins and ends level: the four points of its curve. */
const bend = (from: Point, to: Point): readonly [Point, Point, Point, Point] => {
  const half = (from[0] + to[0]) / 2;
  return [from, [half, from[1]], [half, to[1]], to];
};

const write = (points: readonly Point[]) =>
  points.map(([x, y]) => `${Math.round(x)} ${Math.round(y)}`).join(" ");

/** A share of a bend, and the point where it ends. */
export function bendTo(from: Point, to: Point, share = 1) {
  const [a, b, c, d] = bend(from, to);
  const [ab, bc, cd] = [along(a, b, share), along(b, c, share), along(c, d, share)];
  const [abc, bcd] = [along(ab, bc, share), along(bc, cd, share)];
  const end = along(abc, bcd, share);
  return { line: `M${write([a])}C${write([ab, abc, end])}`, end };
}

/** How far the road has to move to the left, to keep the large key in the window. */
export function scrollOf({ x, width, height }: Key, stage: Stage): number {
  const left = x - LEAN * height;
  const half = left + (width + LEAN * height) / 2;
  return Math.max(0, Math.min(half - 0.42 * stage.width, left - stage.margin));
}
