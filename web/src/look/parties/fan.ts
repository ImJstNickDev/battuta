import { between, part, spring } from "../scene/pieces";
import type { Party } from "./party";

const BLADES = 7;
const LONG = 286;

export default {
  time: 900,
  grown: 0,
  draw: (now) =>
    Array.from({ length: BLADES }, (_, index) => {
      const place = index / (BLADES - 1) - 0.5;
      const up = spring(part(now, 0, 0.35));
      const open = spring(
        part(now, 0.2 + 0.03 * Math.abs(index - 3), 0.85 + 0.03 * Math.abs(index - 3)),
      );
      const angle = (between(-22, 112 * place, open) * Math.PI) / 180;
      const long = LONG * between(0.2, 1, up);
      return {
        x: (long / 2) * Math.sin(angle),
        y: 10 - (long / 2) * Math.cos(angle),
        w: 112,
        h: long,
        turn: (angle * 180) / Math.PI,
        shape: "polygon(6% 4%,94% 0,53% 100%,47% 100%)",
        fill:
          ["light-dark(#d14a86, #ee82b0)", "light-dark(#e8590c, #ff9a4a)", "var(--hand)"][
            index % 3
          ] ?? "",
      };
    }),
} satisfies Party;
