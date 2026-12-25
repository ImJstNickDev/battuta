import { arch, between, fall, part, slow, spring } from "../scene/pieces";
import type { Party } from "./party";

/** The two larger ones: the lower stands in the white of the step, as in snow. */
const [LOW, HIGH] = [232, 190];
const TOP = -258;

export default {
  time: 1300,
  grown: 0.72,
  ball(now) {
    const up = part(now, 0, 0.6);
    // Up while they come, then down on top of them.
    return { y: up < 0.5 ? -330 * slow(2 * up) : between(-330, TOP, fall(2 * up - 1)) };
  },
  draw(now) {
    const press = 1 - 0.09 * arch(part(now, 0.58, 0.78));
    const low = spring(part(now, 0.06, 0.36));
    const high = spring(part(now, 0.2, 0.5));
    const nose = spring(part(now, 0.78, 1));
    return [
      {
        x: 0,
        y: -66 + 90 * (1 - low),
        w: LOW * low,
        h: LOW * low * press,
        shape: "circle(50%)",
        fill: "var(--snow)",
      },
      {
        x: 0,
        y: -182 * press + 120 * (1 - high),
        w: HIGH * high,
        h: HIGH * high * press,
        shape: "circle(50%)",
        fill: "var(--snow)",
      },
      {
        x: 6,
        y: -222 * press,
        w: 17,
        h: 17,
        lean: 22.62,
        fill: "var(--on-strike)",
        fade: now > 0.42 ? 1 : 0,
      },
      {
        x: 14,
        y: -178 * press,
        w: 17,
        h: 17,
        lean: 22.62,
        fill: "var(--on-strike)",
        fade: now > 0.42 ? 1 : 0,
      },
      {
        x: 72 + 36 * nose,
        y: TOP - 78,
        w: 72 * nose,
        h: 38,
        shape: "polygon(0 0,100% 62%,0 100%)",
        fill: "light-dark(#e8590c, #ff9a4a)",
        fade: nose > 0 ? 1 : 0,
      },
    ];
  },
} satisfies Party;
