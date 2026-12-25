/** Where people stand when a list of them becomes a flight of steps: the first one on the highest. */
import { LEAN, type Point, type Stage, type Step } from "../../look/stairs";

/** The place of the people left out, among the ones who are seen. */
export const HOLE = -1;

const upTo = (count: number) => Array.from({ length: count }, (_, index) => index);

/**
 * Whom to show when there is not room for everybody: the first ones, and whoever is looking with
 * the people next to them. Numbers count from the first one of all.
 */
export function seen(total: number, mine: number, room: number): number[] {
  if (total <= room) return upTo(total);
  if (mine < room - 1) return [...upTo(room - 1), HOLE];
  const around = [mine - 1, mine, mine + 1].filter((one) => one < total);
  // In a narrow window you matter more than your neighbours, and so does the first one.
  while (around.length > Math.max(1, room - 4)) around.splice(around.at(-1) === mine ? 0 : -1, 1);
  return [...upTo(room - 1 - around.length), HOLE, ...around];
}

/** People who have come equally far stand on one step. `list` begins with the first one. */
export function tied<One extends { readonly place: number | undefined }>(
  list: readonly One[],
): One[][] {
  const steps: One[][] = [];
  for (const one of list) {
    const last = steps.at(-1);
    if (one.place && last?.[0]?.place === one.place) last.push(one);
    else steps.push([one]);
  }
  return steps;
}

/** Balls that a step shows. How many more there are is written next to them. */
export const BALLS = 3;

export interface Tread extends Step {
  /** Where the ball stands. */
  readonly top: Point;
  /** Pixels from one ball to the next one on the same step. */
  readonly apart: number;
}

const GAP = 6;
/** The lowest step has its number inside, and over the highest there is a ball. */
const FOOT = 84;

/** Room for the two lines about somebody, and for their ball, in pixels. */
export interface Size {
  readonly line: number;
  readonly label: number;
  readonly ball: number;
}

export function sizeOf({ width, d }: Stage, people: number): Size {
  if (width < 700) return { line: 66, label: 132, ball: 34 };
  // Three have the whole window for themselves.
  if (people <= 3) return { line: 92 * d, label: 380 * Math.max(1, d), ball: 84 * d };
  return { line: Math.max(54, 58 * d), label: 280 * Math.max(1, d), ball: Math.max(40, 50 * d) };
}

export const roomFor = ({ width, height, margin, d }: Stage, { line, label, ball }: Size): number =>
  Math.floor(
    Math.max(
      3,
      Math.min(
        12,
        1 + (height - FOOT * d - 1.4 * ball) / line,
        1 + (width - 2 * margin - label - 1.6 * ball) / (1.35 * ball),
      ),
    ),
  );

/**
 * From the lowest to the highest, with the balls that stand on each. The last step goes on to the
 * edge of the window.
 */
export function flight(
  balls: readonly number[],
  stage: Stage,
  { line, label, ball }: Size,
): Tread[] {
  const { width, height, margin, d } = stage;
  const jumps = Math.max(1, balls.length - 1);
  const top = height - 1.4 * ball;
  // Few people: taller steps, or they would hide in a corner of the window.
  const rise = Math.min(2.4 * line, (top - FOOT * d) / jumps);
  const low = Math.max(FOOT * d, Math.min(0.34 * height, top - rise * jumps - 0.2 * height));
  const first = margin + label;
  // Many balls make a step longer, as far as the others leave room.
  const more = balls.reduce((sum, one) => sum + one - 1, 0);
  const room = width - margin - 1.6 * ball - first;
  const apart = Math.max(
    0,
    Math.min(1.06 * ball, (room - 1.35 * ball * jumps) / Math.max(1, more)),
  );
  const along = Math.min(Math.max(240 * d, 3 * ball), (room - apart * more) / jumps);
  let left = Math.max(first, width - margin - 2.6 * ball - along * jumps - apart * more);
  return balls.map((count, index) => {
    const tall = low + rise * index;
    const last = index === balls.length - 1;
    const long = along + apart * (count - 1);
    const middle = Math.max(0.75 * ball, (Math.min(along, 2.2 * ball) + LEAN * (rise - ball)) / 2);
    const tread: Tread = {
      x: left + LEAN * tall,
      width: last ? width : long + LEAN * rise - GAP,
      height: tall,
      top: [Math.min(left + middle, width - 0.6 * ball - apart * (count - 1)), -tall],
      apart,
    };
    left += long;
    return tread;
  });
}
