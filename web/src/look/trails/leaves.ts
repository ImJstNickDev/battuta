import { DIAMOND, fall, part, RADIUS, spread } from "../scene/pieces";
import type { Trail } from "./trail";

const COLOURS = [
  ["light-dark(#d4560a, #f59339)", "light-dark(#a53f05, #d1701c)"],
  ["light-dark(#8a4b1d, #c58a55)", "light-dark(#65330f, #a06a39)"],
] as const;

export default {
  draw: (now, at) =>
    [0.14, 0.3, 0.46, 0.62, 0.78].map((born, index) => {
      const life = part(now, born, born + 0.9);
      const [x, y] = at(born);
      const [light, dark] = COLOURS[index % 2 ? 1 : 0];
      const size = Math.min(1, 8 * life) * (1 - fall(part(life, 0.72, 1)));
      const swing = Math.sin(2 * Math.PI * (1.1 * life + 0.25 * index));
      return {
        x: x + 30 * swing - 20 * life,
        y: y - RADIUS + 150 * life - 10 * Math.abs(swing),
        w: (28 + 10 * spread(index)) * size,
        h: 60 * size,
        turn: 60 + 42 * swing,
        shape: DIAMOND,
        fill: `linear-gradient(90deg, ${light} 50%, ${dark} 50%)`,
      };
    }),
} satisfies Trail;
