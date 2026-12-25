import { part, slow, smooth } from "../scene/pieces";
import type { Party } from "./party";

const LANTERNS = [
  { x: -178, up: 228, late: 0.08, size: 1, fill: "light-dark(#d14a86, #ee82b0)" },
  { x: -88, up: 332, late: 0, size: 0.86, fill: "light-dark(#e8590c, #ff9a4a)" },
  { x: 72, up: 350, late: 0.14, size: 0.94, fill: "light-dark(#7a4fc0, #ab86e6)" },
  { x: 168, up: 250, late: 0.05, size: 1.08, fill: "light-dark(#d14a86, #ee82b0)" },
] as const;

export default {
  time: 1500,
  grown: 0,
  draw: (now) =>
    LANTERNS.flatMap(({ x, up, late, size, fill }, index) => {
      const life = part(now, late, late + 0.84);
      const y = 60 - (60 + up) * slow(life);
      const sway = (1 - life) * Math.sin(9 * life + index);
      const at = x + 16 * sway;
      const light = smooth(part(now, late + 0.1, late + 0.4));
      return [
        {
          x: at,
          y,
          w: 62 * size,
          h: 84 * size,
          lean: 0,
          turn: 6 * sway,
          shape: "polygon(18% 0,82% 0,100% 24%,86% 100%,14% 100%,0 24%)",
          fill,
        },
        {
          x: at,
          y: y + 6 * size,
          w: 30 * size,
          h: 30 * size,
          turn: 6 * sway,
          lean: 0,
          fill: "#fff3c4",
          fade: light,
        },
      ];
    }),
} satisfies Party;
