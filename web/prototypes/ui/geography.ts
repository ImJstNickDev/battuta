/** Where everything is on the path, in design pixels: a window is 810 of them high. */
import { LEAN, type Point, route } from "./shapes";

export const HEIGHT = 810;
/** From the edge of a unit to the edge of the next one. */
export const WIDTH = 1400;
/** How far to the right the foot of an edge is from its head. */
export const FOOT = LEAN * HEIGHT;

const HIGH = 388;
const LOW = 518;

/** The six stops of a unit. The last one stands across the edge: it opens the next unit. */
export const STOPS: readonly Point[] = [
  [446, LOW],
  [680, HIGH],
  [950, LOW],
  [1200, HIGH],
  [1394, LOW],
  [1572, HIGH],
];

export function placeOf(unit: number, stop: number): Point {
  const [x, y] = STOPS[stop] ?? [0, 0];
  return [unit * WIDTH + x, y];
}

/** The stretch of road that ends at each stop. It comes from the last stop of the unit before. */
export const ROADS: readonly string[] = STOPS.map(([x, y], index) => {
  const [fromX, fromY] = STOPS[index - 1] ?? [(STOPS.at(-1)?.[0] ?? 0) - WIDTH, HIGH];
  const middle = (fromX + x) / 2;
  const bend = (LEAN * Math.abs(y - fromY)) / 2;
  return route(
    [
      [fromX, fromY],
      [middle - bend, fromY],
      [middle + bend, y],
      [x, y],
    ],
    26,
  );
});

/** The ground of each unit has its own colour, and they come round. */
const GROUNDS = ["pink", "sky", "mint", "lilac", "lime"] as const;
export const groundOf = (unit: number) => GROUNDS[unit % GROUNDS.length] ?? "pink";
