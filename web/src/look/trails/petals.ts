import { fall, part, RADIUS, SLOPE, spread } from "../scene/pieces";
import type { Trail } from "./trail";

export default {
  draw: (now, at) =>
    Array.from({ length: 7 }, (_, index) => {
      const born = 0.1 + 0.115 * index;
      const life = part(now, born, born + 0.8);
      const [x, y] = at(born);
      const size = Math.min(1, 8 * life) * (1 - fall(part(life, 0.65, 1)));
      return {
        x: x + 16 * Math.sin(4 * life + index) - 30 * life,
        y: y - RADIUS - 30 + 60 * spread(index) + 150 * (0.7 * life + 0.3 * fall(life)),
        w: 23 * size,
        h: 36 * size,
        turn: 360 * spread(index) + 260 * life * (index % 2 ? 1 : -1),
        lean: SLOPE,
        fill: index % 3 ? "light-dark(#d64a8e, #f48fbd)" : "light-dark(#f7a3c8, #ffd0e4)",
      };
    }),
} satisfies Trail;
