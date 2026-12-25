import { between, part, RADIUS, slow, spring } from "../scene/pieces";
import type { Trail } from "./trail";

/** Share of the jump when it is as high as it gets. */
const TOP = 0.3;

export default {
  flying: 0.6,
  jump(share) {
    const down = part(share, TOP, 1);
    const across = share < TOP ? 0.18 * (share / TOP) ** 2 : between(0.18, 1, down);
    return [
      across,
      across,
      1.5 * (share < TOP ? slow(share / TOP) : 1 - down ** 1.4),
      0.16 * Math.sin(2 * Math.PI * down) * (1 - down),
    ];
  },
  draw(now, at, tall = 2 * RADIUS) {
    const [x, y] = at(Math.min(1, now));
    const open = spring(part(now, TOP - 0.06, TOP + 0.16));
    const shut = part(now, 1, 1.3);
    const sway = 14 * Math.sin(2 * Math.PI * part(now, TOP, 1)) * (1 - part(now, TOP, 1));
    const seen = now > TOP - 0.06 && shut < 1;
    // It holds the ball in the middle, and what is taller by its base: some of those are thin above it.
    const hold = tall > 2 * RADIUS ? 16 : RADIUS;
    const foot = [x, y - hold] as const;
    const ropes = tall + 28 - hold - 44 * shut;
    const away = (sway * Math.PI) / 180;
    // It hangs on that: everything turns around it.
    const hang = (side: number, up: number): [number, number] => [
      foot[0] + side * Math.cos(away) + up * Math.sin(away),
      foot[1] - up * Math.cos(away) + side * Math.sin(away),
    ];
    const wide = 140 * Math.max(0.08, open) * (1 - 0.5 * shut);
    const high = 70 * Math.max(0.08, open) * (1 - shut);
    const lines = [-1, 0, 1].map((side) => {
      const [topX, topY] = hang((side * wide) / 2.15, ropes);
      const length = Math.hypot(topX - foot[0], topY - foot[1]);
      return {
        x: (topX + foot[0]) / 2,
        y: (topY + foot[1]) / 2,
        w: length,
        h: 4,
        turn: (Math.atan2(topY - foot[1], topX - foot[0]) * 180) / Math.PI,
        fill: "var(--ink)",
        fade: seen ? 1 : 0,
      };
    });
    const [topX, topY] = hang(0, ropes + high / 2);
    return [
      ...lines,
      {
        x: topX,
        y: topY,
        w: wide,
        h: high,
        turn: sway,
        shape: "ellipse(50% 100% at 50% 100%)",
        fill: "repeating-linear-gradient(90deg, var(--snow) 0 20%, var(--you) 20% 40%)",
        fade: seen ? 1 : 0,
      },
    ];
  },
} satisfies Trail;
