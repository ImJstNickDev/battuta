import { arch, smooth } from "../scene/pieces";
import type { Trail } from "./trail";

const WIDE = 0.45;

export default {
  jump(share) {
    // The way goes on slowly while the ball turns, so that the loop stays round.
    const turn = 2 * Math.PI * smooth(share);
    const across = share + (0.7 * Math.sin(2 * Math.PI * share)) / (2 * Math.PI);
    return [
      across,
      across,
      0.95 * arch(share) + WIDE * (1 - Math.cos(turn)),
      WIDE * Math.sin(turn),
    ];
  },
} satisfies Trail;
