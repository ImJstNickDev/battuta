/** Where every step of a page stands, and how the ball jumps from one to the next. */

/** The rows of a keyboard are shifted: a column leans by 5 parts every 12, top to the left. */
export const LEAN = 5 / 12;

/** From the left end of the ground line: up is negative. */
export type Point = readonly [x: number, y: number];

/** Milliseconds that a page stands still before something moves in it: first it is seen. */
export const SEEN = 160;
/** Milliseconds of a jump: a long one, and a hop or one of many in a row. */
export const [JUMP, HOP] = [620, 360];

/** A leaning step. It stands on the ground line, and `x` is its left foot. */
export interface Step {
  readonly x: number;
  readonly width: number;
  readonly height: number;
}

/** Where some words are, measured as a `Point`. */
export interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** The room for the steps, in pixels. */
export interface Stage {
  readonly width: number;
  readonly height: number;
  readonly margin: number;
  /** One design pixel. */
  readonly d: number;
  /** The words that lie over it: neither the ball nor its way touches them. */
  readonly words?: readonly Box[];
  /** What somebody has put between the letters, in ems: words take more lines. */
  readonly spaced?: number;
}

/** What is written on the wide step of a page needs this height, in design pixels. */
const NEED = 240;
/** How much of the last step has to be in the window, in design pixels: at its foot, at its top. */
const [TAIL, HEAD] = [100, 190];
/** No step but the wide one is larger than this, in design pixels. */
const WIDEST = 150;

/** In design pixels: how high the ball jumps. */
export const RISE = 96;
/** The ball, and the air around the words. */
const [RADIUS, AIR] = [51, 14];

const GAP = 6;
/** Heights are shares of the stage. */
const [LOW, HIGH, FALL] = [0.42, 0.857, 0.082];

/**
 * Steps that go up. The ones behind are lower, the last one is always as high and leaves the
 * window. `here` is the wide one, which holds the button, or -1 before the first. `aside` is out of
 * the way, and lower than its place: the ball jumps over it. `widest` is how wide the others can be.
 * Where there are words they go up later, and all at once.
 */
export function stairs(
  count: number,
  here: number,
  stage: Stage,
  need = NEED,
  tail = TAIL,
  aside = -1,
  widest = WIDEST,
): Step[] {
  const { words = [] } = stage;
  let [best, fewest]: [Step[], number] = [[], Infinity];
  for (let late = 0; late <= 10 && fewest > 0; late++) {
    const steps = flightOf(count, here, stage, need, tail, aside, widest, late / 10);
    const touched = words.length > 0 ? touching(steps, here, aside, stage, words) : 0;
    if (touched < fewest) [best, fewest] = [steps, touched];
  }
  return best;
}

/** `late` is 0 for steps that go up evenly, and 1 for those that stay low as long as they can. */
function flightOf(
  count: number,
  here: number,
  { width, margin, d, spaced = 0, height: all }: Stage,
  need: number,
  tail: number,
  aside: number,
  widest: number,
  late: number,
): Step[] {
  // A tall window has air above the steps, not steps as tall as a building.
  const height = Math.min(all, Math.max(420, 0.62 * width));
  const last = count - 1;
  // Letters stop shrinking before the drawings do, and on a phone the button takes two lines.
  const lines = width < 480 ? 40 : 0;
  const least = Math.min(
    0.75,
    (need * (1 + 4 * spaced) * Math.max(d, 0.72 * d + 0.28) + lines) / height,
  );
  const rising = LOW + LOW * Math.max(0, here / last - 1 / 3);
  const low = here < 0 ? between(0.24, 0.12, late) : Math.max(least, between(rising, least, late));
  const fall = Math.min(FALL, (low - 0.18) / Math.max(1, here));
  const heightOf = (index: number) =>
    height *
    (index <= here
      ? low - fall * (here - index)
      : low + (HIGH - low) * ((index - here) / (last - here)) ** (1.15 + 2 * late));

  const start = margin + LEAN * heightOf(0);
  // All of it fits in a phone, with the corner that leans out on the left.
  const wide = Math.min(
    Math.max(330, 460 * d),
    width - 1.5 * margin - LEAN * heightOf(Math.max(0, here)),
  );
  const others = here < 0 ? last : last - 1;
  const room = width - start - (here < 0 ? 0 : wide + GAP) - tail * d;
  const narrow = Math.min(Math.max(96, room / others - GAP), widest * d);
  let x = start;
  return Array.from({ length: count }, (_, index) => {
    const step = {
      x,
      width: index === here ? wide : index === last ? width : narrow,
      height: heightOf(index) * (index === aside && index !== here ? 0.7 : 1),
    };
    x += step.width + GAP;
    return step;
  });
}

const between = (from: number, to: number, share: number) => from + (to - from) * share;

/** How many places of the ball, of its way and of the steps lie over the words, or too near. */
function touching(
  steps: readonly Step[],
  here: number,
  aside: number,
  stage: Stage,
  words: readonly Box[],
): number {
  const { d } = stage;
  const shift = shiftOf(steps, here, stage);
  const count = ([x, y]: Point, around: number) =>
    words.filter(
      ({ left, right, top, bottom }) =>
        x - shift > left - around &&
        x - shift < right + around &&
        y > top - around &&
        y < bottom + around,
    ).length;
  const tops = steps.filter((_, index) => index !== aside).map((step) => topOf(step, stage));
  const ways = tops.slice(1).flatMap((to, index) => {
    const from = tops[index] ?? to;
    return Array.from({ length: 13 }, (_, part) => during(from, to, RISE * d, part / 12));
  });
  const corners = steps.map(({ x, height }): Point => [x - LEAN * height, -height]);
  const ball = steps[here] && topOf(steps[here], stage);
  return (
    [...ways, ...corners].reduce((sum, point) => sum + count(point, AIR * d), 0) +
    (ball ? count([ball[0], ball[1] - RADIUS * d], (RADIUS + AIR) * d) : 0)
  );
}

/** Between two stairs with the same steps. */
export const mix = (from: readonly Step[], to: readonly Step[], share: number): Step[] =>
  to.map((step, index) => {
    const start = from[index] ?? step;
    return {
      x: between(start.x, step.x, share),
      width: between(start.width, step.width, share),
      height: between(start.height, step.height, share),
    };
  });

/** How far the steps can move to the left: then the words of the last one are in the window. */
export const endOf = (last: Step, { width, d }: Stage): number =>
  last.x - LEAN * last.height + HEAD * d - width;

/** How far the steps have to move to the left, in a window too narrow for all of them. */
export function shiftOf(steps: readonly Step[], here: number, stage: Stage): number {
  const { width, margin } = stage;
  const last = steps.at(-1);
  const step = steps[here];
  if (!last || !step) return 0;
  // A part of the step before stays in sight, if there is room for it.
  const spare = width - 2 * margin - step.width - LEAN * step.height;
  const before = Math.max(0, Math.min(spare, 0.5 * (steps[here - 1]?.width ?? 0)));
  /** The wide step begins at the margin, or ends at the edge of the window. */
  const most = step.x - LEAN * step.height - margin;
  const least = Math.min(most, step.x + step.width - width);
  return Math.max(0, least, Math.min(most - before, endOf(last, stage)));
}

/** Where the ball touches a step. */
export function topOf({ x, width, height }: Step, stage: Stage): Point {
  const left = x - LEAN * height;
  return [left + Math.min(width, Math.max(150 * stage.d, stage.width - left)) / 2, -height];
}

/** A jump is a parabola. All of them are as high, because each lasts one beat. */
const summit = ([ax, ay]: Point, [bx, by]: Point, rise: number): Point => [
  (ax + bx) / 2,
  (ay + by) / 2 - 2 * rise,
];

const along = ([ax, ay]: Point, [bx, by]: Point, share: number): Point => [
  between(ax, bx, share),
  between(ay, by, share),
];

/** Where the ball is after a share of the jump. */
export function during(from: Point, to: Point, rise: number, share: number): Point {
  const top = summit(from, to, rise);
  return along(along(from, top, share), along(top, to, share), share);
}

/** The line that a jump leaves behind, up to a share of it. */
export function trace(from: Point, to: Point, rise: number, share = 1): string {
  const write = ([x, y]: Point) => `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`;
  const turn = along(from, summit(from, to, rise), share);
  return `M${write(from)}Q${write(turn)} ${write(during(from, to, rise, share))}`;
}

export const calm = () =>
  document.documentElement.dataset["motion"] === "less" ||
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A number that has just grown makes itself seen. */
export function pop(number: HTMLElement, value: number): void {
  if (value > 0 && !calm()) number.animate([{ transform: "scale(1.4)" }, {}], 180);
}

/** Calls `frame` with the share of the time that has passed. Without motion, it is all at once. */
export function play(milliseconds: number, frame: (share: number) => void): () => void {
  if (calm()) {
    frame(1);
    return () => {};
  }
  const begin = performance.now();
  let next = requestAnimationFrame(function draw(now) {
    const share = Math.min(1, Math.max(0, (now - begin) / milliseconds));
    frame(share);
    if (share < 1) next = requestAnimationFrame(draw);
  });
  return () => cancelAnimationFrame(next);
}

/** The ground of each unit has its own colour. They come round, in another order each time. */
const GROUNDS = ["sky", "pink", "mint", "lilac", "lime"] as const;
export const groundOf = (unit: number) =>
  GROUNDS[(unit + Math.floor(unit / GROUNDS.length)) % GROUNDS.length] ?? "pink";
