import { part, RADIUS } from "../scene/pieces";
import type { Trail } from "./trail";

export default {
  flying: 0.7,
  draw: (now, at) =>
    [3, 2, 1].map((late) => {
      const [x, y] = at(part(now - 0.13 * late, 0, 1));
      const gone = part(now, 1 + 0.13 * late - 0.05, 1 + 0.13 * late);
      return {
        x,
        y: y - RADIUS,
        w: 2 * RADIUS,
        h: 2 * RADIUS,
        fill: "",
        shape: "ball",
        fade: now > 0.13 * late ? (0.62 - 0.16 * late) * (1 - gone) : 0,
      };
    }),
} satisfies Trail;
