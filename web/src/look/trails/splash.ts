import { fall, part, spread } from "../scene/pieces";
import type { Trail } from "./trail";

const DROP = "polygon(50% 0,100% 64%,50% 100%,0 64%)";

export default {
  best: 1.22,
  draw: (now, at) =>
    Array.from({ length: 8 }, (_, index) => {
      const life = part(now, 0.98, 1.6);
      const [x, y] = at(1);
      const side = index % 2 ? 1 : -1;
      const reach = 70 + 30 * (index >> 1);
      const high = [120, 96, 66, 36][index >> 1] ?? 0;
      const slope = high * 4 * (1 - 2 * life);
      const size =
        (life > 0 && life < 1 ? 1 : 0) * (1 - 0.7 * fall(life)) * (0.8 + 0.5 * spread(index));
      return {
        x: x + side * (24 + reach * life),
        y: y - high * 4 * life * (1 - life) - 4,
        w: 24 * size,
        h: 52 * size,
        // It flies with its head before it.
        turn: (Math.atan2(-side * reach, -slope) * 180) / Math.PI,
        fill: "light-dark(#0f7fb8, #7fd0f2)",
        shape: DROP,
      };
    }),
} satisfies Trail;
