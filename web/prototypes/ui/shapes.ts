/** The drawings of the path: keys that lean, lines with round corners, the metronome. */

/** The rows of a keyboard are shifted: a column leans by 5 parts every 12, top to the left. */
export const LEAN = 5 / 12;

export type Point = readonly [x: number, y: number];

const round = (value: number) => Math.round(value * 10) / 10;
const write = ([x, y]: Point) => `${round(x)} ${round(y)}`;

/** The point at `distance` from `from`, on the way to `to`: at most half of the way. */
function towards(from: Point, to: Point, distance: number): Point {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const share = Math.min(distance / length, 0.5);
  return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
}

/** A closed shape with round corners. */
export function rounded(points: readonly Point[], radius: number): string {
  const turns = points.map((point, index) => {
    const before = points.at(index - 1) ?? point;
    const after = points[(index + 1) % points.length] ?? point;
    return `${write(towards(point, before, radius))}Q${write(point)} ${write(towards(point, after, radius))}`;
  });
  return `M${turns.join("L")}Z`;
}

/** An open line with round corners. */
export function route(points: readonly Point[], radius: number): string {
  const turns = points.map((point, index) => {
    const before = points[index - 1];
    const after = points[index + 1];
    if (!before || !after) return write(point);
    return `${write(towards(point, before, radius))}Q${write(point)} ${write(towards(point, after, radius))}`;
  });
  return `M${turns.join("L")}`;
}

/** A leaning key seen from above, around the middle of its face when the key is up. */
export function leaning(width: number, height: number, depth: number, radius: number) {
  const shift = (LEAN * height) / 2;
  const [left, right, top, bottom] = [-width / 2, width / 2, -height / 2, height / 2];
  const face: Point[] = [
    [left - shift, top],
    [right - shift, top],
    [right + shift, bottom],
    [left + shift, bottom],
  ];
  return {
    face: rounded(face, radius),
    /** The face and the side below it. */
    body: rounded(
      [
        [left - shift, top],
        [right - shift, top],
        [right + shift, bottom],
        [right + shift, bottom + depth],
        [left + shift, bottom + depth],
        [left - shift, top + depth],
      ],
      radius,
    ),
    box: [left - shift, top, width + 2 * shift, height + depth] as const,
  };
}
