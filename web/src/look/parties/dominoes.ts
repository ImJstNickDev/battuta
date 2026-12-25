import { arch, between, fall, part, smooth, slow } from "../scene/pieces";
import type { Party } from "./party";

const [COUNT, WIDE, TALL, GAP] = [7, 21, 92, 28];
const FIRST = -56;
const LEAN = 5 / 12;
/** The right face of a block, from upright: it starts leaning back. */
const START = -Math.atan(LEAN);
const FACE = Math.hypot(TALL, LEAN * TALL);
/** Where the ball stops. */
const REST = -144;

/** The right foot of a block, on which it turns. */
const foot = (index: number) => FIRST + index * GAP + WIDE;

export default {
  time: 1350,
  grown: 0.72,
  best: 0.86,
  ball(now) {
    const back = part(now, 0, 0.2);
    const push = smooth(part(now, 0.2, 0.3)) - smooth(part(now, 0.34, 0.5));
    return { x: between(0, REST, smooth(back)) + 26 * push, y: -70 * arch(back) };
  },
  draw(now) {
    const up = slow(part(now, 0, 0.16));
    const angles: number[] = [];
    for (let index = COUNT - 1; index >= 0; index--) {
      const begin = 0.29 + 0.062 * index;
      const free = START + (Math.PI / 2 - START) * fall(part(now, begin, begin + 0.34));
      const next = angles[0];
      if (next === undefined) {
        angles.unshift(free);
        continue;
      }
      // It cannot go through the next one: its face rests on the upper left corner of that.
      const pivot = foot(index + 1);
      const cornerX = pivot + FACE * Math.sin(next) - WIDE * Math.cos(next - START);
      const cornerY = FACE * Math.cos(next) + WIDE * Math.sin(next - START);
      const most = Math.atan2(cornerX - foot(index), cornerY);
      angles.unshift(Math.min(free, Math.max(START, most)));
    }
    return angles.map((angle, index) => {
      const turn = angle - START;
      // The middle of the block, seen from its right foot.
      const [dx, dy] = [-WIDE / 2 - (LEAN * TALL) / 2, -TALL / 2];
      return {
        x: foot(index) + dx * Math.cos(turn) - dy * Math.sin(turn),
        y: dx * Math.sin(turn) + dy * Math.cos(turn) + (TALL + 10) * (1 - up),
        w: WIDE,
        h: TALL,
        turn: (turn * 180) / Math.PI,
        lean: 22.62,
        fill: index % 2 ? "var(--you)" : "var(--done)",
      };
    });
  },
} satisfies Party;
