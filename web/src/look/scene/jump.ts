import { during as usual, type Point, trace as line } from "../stairs";
import { between } from "./pieces";

/** Another way to jump. Its three shares are of the way, of the climb and of the usual height. */
export type Jump = (
  share: number,
) => readonly [across: number, climb: number, up: number, side?: number];

/** Where the ball is after a share of the jump, and the line up to there. */
export function jumping(jump?: Jump): {
  during: typeof usual;
  trace: (from: Point, to: Point, rise: number, share: number) => string;
} {
  if (!jump) return { during: usual, trace: line };
  const during = (from: Point, to: Point, rise: number, share: number): Point => {
    const [across, climb, up, side = 0] = jump(share);
    return [
      between(from[0], to[0], across) + side * rise,
      between(from[1], to[1], climb) - up * rise,
    ];
  };
  return {
    during,
    trace: (from, to, rise, share) =>
      `M${Array.from({ length: 41 }, (_, index) => {
        const [x, y] = during(from, to, rise, (share * index) / 40);
        return `${x.toFixed(1)} ${y.toFixed(1)}`;
      }).join("L")}`,
  };
}
