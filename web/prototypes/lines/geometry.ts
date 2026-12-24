/**
 * The drawing of the lines, one for each finger.
 *
 * On a staggered keyboard the keys of a finger lean 1.25 key widths over three
 * rows: 5 to 12. A straight line at that slope passes within a twelfth of a key
 * of every key centre, and it is the only angle in the whole drawing.
 *
 * Every lane comes down through its letters, then turns towards the edge of the
 * window. Lanes of the same finger turn at the same height, so they merge there.
 *
 * All lengths are in key widths. The digits are on row 0, the letters on 1 to 3.
 */
import { type Finger, REST_LANE } from "../data/keyboard";

const SLOPE = 5 / 12;

const RADIUS = 0.42;

/** Height at which each finger turns: the little finger first. */
const TURNS = [4.25, 4.67, 5.09, 5.51];
export const turnOf = (finger: Finger) => TURNS[finger < 4 ? finger : 7 - finger] ?? 0;

/** Every lane of a finger, starting with the one where it rests. */
export const lanesOf = (finger: Finger): readonly number[] => {
  const rest = REST_LANE[finger] ?? 0;
  return [rest, ...({ 0: [-1], 3: [4], 4: [5], 7: [10, 11] }[finger as number] ?? [])];
};

/** Horizontal position of a lane at a given height. */
export const laneAt = (lane: number, y: number) => 1.5 + lane + SLOPE * y;

const point = (x: number, y: number) => `${x.toFixed(4)} ${y.toFixed(4)}`;

/** Down a lane, from one row to another. */
export const between = (lane: number, from: number, to: number) =>
  `M${point(laneAt(lane, from), from)}L${point(laneAt(lane, to), to)}`;

/** Down a lane from `top`, round the corner, then sideways to the edge of the window. */
export function lineOf(
  finger: Finger,
  lane: number,
  top: number,
  edge: number,
  turn = turnOf(finger),
): string {
  const corner = laneAt(lane, turn);
  const left = finger < 4;
  // Angle between the lane and the horizontal part, seen from the corner.
  const angle = Math.acos((left ? -5 : 5) / 13);
  const before = RADIUS * Math.tan(angle / 2);
  return [
    `M${point(laneAt(lane, top), top)}`,
    `L${point(corner - (before * 5) / 13, turn - (before * 12) / 13)}`,
    `A${RADIUS} ${RADIUS} 0 0 ${left ? 1 : 0} ${point(corner + (left ? -before : before), turn)}`,
    `L${point(edge, turn)}`,
  ].join("");
}
