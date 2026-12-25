import { crossed, fall, part, RADIUS, spread } from "../scene/pieces";
import type { Trail } from "./trail";

const FLAKE = crossed(3, 17);

export default {
  draw: (now, at) =>
    [0.16, 0.32, 0.48, 0.64, 0.8].map((born, index) => {
      const life = part(now, born, born + 0.85);
      const [x, y] = at(born);
      const size =
        (42 + 20 * spread(index)) * Math.min(1, 8 * life) * (1 - fall(part(life, 0.6, 1)));
      return {
        x: x + 9 * Math.sin(5 * life + 2 * index) - 26 * life,
        y: y - RADIUS + 150 * (0.6 * life + 0.4 * fall(life)),
        w: size,
        h: size,
        turn: 90 * life * (index % 2 ? 1 : -1),
        shape: FLAKE,
        fill: "var(--snow)",
      };
    }),
} satisfies Trail;
