import { part, RADIUS, spring } from "../scene/pieces";
import type { Trail } from "./trail";

/** A left foot: the sole, then four toes. */
const FOOT =
  'path("M16 44L76 34L84 62L66 100H36L30 72zM8 36L0 22L12 14L22 30zM28 28L22 10L36 4L44 22zM50 22L46 2L62 0L66 18zM72 26L72 0H98V26z")';
const COUNT = 4;

export default {
  draw: (now, at) =>
    Array.from({ length: COUNT }, (_, index) => {
      const where = 0.05 + 0.2 * index;
      const [[ax, ay], [bx, by]] = [at(where - 0.03), at(where + 0.03)];
      const turn = Math.atan2(by - ay, bx - ax);
      const side = index % 2 ? 1 : -1;
      const size =
        spring(part(now, where + 0.05, where + 0.2)) * (1 - part(now, where + 0.75, where + 0.9));
      return {
        x: (ax + bx) / 2 - side * 25 * Math.sin(turn),
        y: (ay + by) / 2 + side * 25 * Math.cos(turn) - RADIUS,
        w: side * -48 * size,
        h: 66 * size,
        turn: (turn * 180) / Math.PI + 90,
        shape: FOOT,
        fill: "var(--you)",
      };
    }),
} satisfies Trail;
