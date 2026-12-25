import { part, slow, spread } from "../scene/pieces";
import type { Party } from "./party";

const BARS = 10;
const BURSTS = [
  { x: -148, y: -222, born: 0.02, far: 72, fill: "light-dark(#e8590c, #ff9a4a)" },
  { x: 150, y: -236, born: 0.24, far: 72, fill: "light-dark(#d14a86, #ee82b0)" },
  { x: -6, y: -334, born: 0.46, far: 74, fill: "var(--you)" },
] as const;

export default {
  time: 1600,
  grown: 0,
  draw: (now) =>
    BURSTS.flatMap(({ x, y, born, far, fill }) => {
      const life = part(now, born, born + 0.48);
      const head = slow(life);
      const tail = 0.4 * slow(part(life, 0.2, 1));
      return Array.from({ length: BARS }, (_, index) => {
        const angle = (2 * Math.PI * (index + 0.3)) / BARS;
        const reach = far * (index % 2 ? 1 : 0.74 + 0.1 * spread(index));
        const [from, to] = [16 + reach * tail, 16 + reach * head];
        return {
          x: x + ((from + to) / 2) * Math.cos(angle),
          y: y + ((from + to) / 2) * Math.sin(angle),
          w: Math.max(0.01, to - from),
          h: 12,
          turn: (angle * 180) / Math.PI,
          fill,
          fade: life > 0 ? 1 : 0,
        };
      });
    }),
} satisfies Party;
