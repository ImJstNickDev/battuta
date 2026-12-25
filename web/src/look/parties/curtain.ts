import { between, part, slow, SLOPE, spring } from "../scene/pieces";
import type { Party } from "./party";

const FOLDS = 5;
const TALL = 236;
/** How wide a side is when it is closed, and when it is gathered. */
const [SHUT, OPEN] = [152, 64];

export default {
  time: 1150,
  grown: 0.42,
  draw(now) {
    // It closes in front of the ball, then opens: the ball has the points.
    const closed = slow(part(now, 0, 0.26));
    const opened = spring(part(now, 0.4, 0.95));
    const up = slow(part(now, 0, 0.2));
    const wide = now < 0.4 ? between(OPEN, SHUT, closed) : between(SHUT, OPEN, opened);
    const folds = [-1, 1].flatMap((side) =>
      Array.from({ length: FOLDS }, (_, index) => {
        const fold = wide / FOLDS;
        return {
          x: side * (SHUT - fold * (index + 0.5)) + (5 / 12) * (82 - TALL / 2),
          y: -TALL / 2 + TALL * (1 - up),
          w: fold + 1,
          h: TALL,
          lean: SLOPE,
          fill: index % 2 ? "light-dark(#7c2a5e, #b9588f)" : "light-dark(#9c3a78, #d277a9)",
          // Gathered, it hangs behind the points.
          front: now < 0.58,
        };
      }),
    );
    return [
      ...folds,
      {
        x: (5 / 12) * (82 - TALL - 17),
        y: -TALL - 17 + (TALL + 40) * (1 - up),
        w: 2 * SHUT + 30,
        h: 34,
        lean: SLOPE,
        fill: "var(--done)",
        front: true,
      },
    ];
  },
} satisfies Party;
