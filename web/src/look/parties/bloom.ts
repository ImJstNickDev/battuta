import { GROWN, part, slow, spring } from "../scene/pieces";
import type { Party } from "./party";

const HIGH = 166;
const PETALS = 5;

const rise = (now: number) => HIGH * slow(part(now, 0, 0.42));

export default {
  time: 1200,
  grown: 0.34,
  ball: (now) => ({ y: -rise(now) }),
  draw(now) {
    const high = rise(now);
    const middle = -high - GROWN;
    const leaf = (side: number, from: number) => {
      const open = spring(part(now, from, from + 0.3));
      return {
        x: side * 48 * open,
        y: -38 - 10 * side - 8 * open,
        w: side * 92 * open,
        h: 40,
        turn: side * -18,
        lean: -22.62 * side,
        fill: "light-dark(#2f7d4f, #58b07f)",
        fade: open > 0 ? 1 : 0,
      };
    };
    return [
      leaf(1, 0.2),
      leaf(-1, 0.3),
      { x: 0, y: -high / 2 - 10, w: 16, h: high + 30, fill: "light-dark(#2f7d4f, #58b07f)" },
      ...Array.from({ length: PETALS }, (_, index) => {
        const begin = 0.4 + 0.07 * index;
        const open = spring(part(now, begin, begin + 0.3));
        const turn = -162 + 72 * index;
        const angle = (turn * Math.PI) / 180;
        const far = GROWN + 6 + 14 * open;
        return {
          x: far * Math.cos(angle),
          y: middle + far * Math.sin(angle),
          w: 104 * open,
          h: 100 * open,
          turn: turn + 90 - 14 * (1 - open),
          lean: 22.62,
          fill: index % 2 ? "light-dark(#e76aa6, #f79ac6)" : "light-dark(#d64a8e, #f07fb4)",
          fade: open > 0 ? 1 : 0,
        };
      }),
    ];
  },
} satisfies Party;
