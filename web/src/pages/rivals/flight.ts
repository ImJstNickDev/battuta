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

export interface Tread extends Step {
  /** Where the ball stands. */
  readonly top: Point;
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

export function sizeOf({ width, d }: Stage): Size {
  if (width < 700) return { line: 66, label: 132, ball: 34 };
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

/** From the lowest to the highest. The last one goes on to the edge of the window. */
export function flight(count: number, stage: Stage, { line, label, ball }: Size): Tread[] {
  const { width, height, margin, d } = stage;
  const jumps = Math.max(1, count - 1);
  const top = height - 1.4 * ball;
  // Few people: taller steps, or they would hide in a corner of the window.
  const rise = Math.min(2.4 * line, (top - FOOT * d) / jumps);
  const low = Math.max(FOOT * d, Math.min(0.34 * height, top - rise * jumps - 0.2 * height));
  const first = margin + label;
  const along = Math.min(240 * d, (width - margin - 1.6 * ball - first) / jumps);
  const start = Math.max(first, width - margin - 2.6 * ball - along * jumps);
  return Array.from({ length: count }, (_, index) => {
    const tall = low + rise * index;
    const left = start + along * index;
    const last = index === count - 1;
    const middle = Math.max(0.75 * ball, (Math.min(along, 2.2 * ball) + LEAN * (rise - ball)) / 2);
    return {
      x: left + LEAN * tall,
      width: last ? width : along + LEAN * rise - GAP,
      height: tall,
      top: [Math.min(left + middle, width - 0.6 * ball), -tall],
    };
  });
}
