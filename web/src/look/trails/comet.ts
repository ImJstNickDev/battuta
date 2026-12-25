import { between, part, RADIUS, slow } from "../scene/pieces";
import type { Trail } from "./trail";

const TAILS = [
  { side: -1, long: 0.62, wide: 40, fill: "light-dark(#e8590c, #ff9a4a)" },
  { side: 1, long: 0.62, wide: 40, fill: "light-dark(#e8590c, #ff9a4a)" },
  { side: 0, long: 1, wide: 56, fill: "var(--you)" },
] as const;

export default {
  flying: 0.62,
  draw(now, at) {
    const head = at(Math.min(1, now));
    const length = 190 * slow(part(now, 0, 0.35)) * (1 - slow(part(now, 0.96, 1.4)));
    // It points where the ball was: on a curve, the tail comes a little later.
    const before = at(Math.max(0, Math.min(1, now) - 0.16));
    const turn = Math.atan2(head[1] - before[1], head[0] - before[0]);
    const [along, across] = [Math.cos(turn), Math.sin(turn)];
    return TAILS.map(({ side, long, wide, fill }) => {
      const far = length * long;
      const off = side * between(26, 20, part(now, 0, 1));
      return {
        x: head[0] - along * (far / 2) - across * off,
        y: head[1] - RADIUS - across * (far / 2) + along * off,
        w: far,
        h: wide,
        turn: (turn * 180) / Math.PI + side * 12,
        shape: "polygon(0 50%,100% 0,100% 100%)",
        fill,
        fade: now > 0.02 && length > 1 ? 1 : 0,
      };
    });
  },
} satisfies Trail;
