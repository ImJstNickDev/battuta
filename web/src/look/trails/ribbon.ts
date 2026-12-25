import { part, RADIUS } from "../scene/pieces";
import type { Trail } from "./trail";

const SLICES = 16;
/** The pen leans, so the band turns thin where the ball falls. */
const PEN = [(5 / 12) * RADIUS, RADIUS] as const;

export default {
  flying: 0.66,
  draw(now, at) {
    const head = Math.min(1, now);
    const tail = part(now, 0.55, 1.4);
    return Array.from({ length: SLICES }, (_, index) => {
      const from = Math.max(tail, index / SLICES);
      const to = Math.min(head, (index + 1) / SLICES + 0.006);
      if (from >= to) return { x: 0, y: 0, w: 0, h: 0, fill: "var(--you)", fade: 0 };
      const [[ax, ay], [bx, by]] = [at(from), at(to)];
      const length = Math.hypot(bx - ax, by - ay);
      const [along, across] = [(bx - ax) / length, (by - ay) / length];
      // The pen, seen from the slice.
      const [side, high] = [PEN[0] * along + PEN[1] * across, PEN[1] * along - PEN[0] * across];
      return {
        x: (ax + bx) / 2,
        y: (ay + by) / 2 - RADIUS,
        w: length + 0.8,
        h: high,
        turn: (Math.atan2(across, along) * 180) / Math.PI,
        lean: (Math.atan2(side, high) * 180) / Math.PI,
        fill: "light-dark(#2a97a4, #2a8390)",
      };
    });
  },
} satisfies Trail;
