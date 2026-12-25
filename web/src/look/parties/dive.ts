import { arch, between, fall, part, slow, spring } from "../scene/pieces";
import type { Party } from "./party";

const DEEP = 96;
const WATER = "light-dark(#2b9bd0, #2f86b3)";

export default {
  time: 1500,
  grown: 0.8,
  best: 0.84,
  ball(now) {
    if (now < 0.22) return { y: -210 * slow(now / 0.22) };
    if (now < 0.4) return { y: between(-210, 0, fall(part(now, 0.22, 0.4))) };
    return { y: between(0, -DEEP + 4, spring(part(now, 0.5, 0.8))) };
  },
  draw(now) {
    const flood = slow(part(now, 0, 0.18));
    // A high splash when it goes in, a low one when it comes out: some of that stays, as water.
    const splashes = [
      { share: part(now, 0.36, 0.72), tall: 200, near: 34, rest: 0 },
      { share: part(now, 0.6, 1), tall: 120, near: 74, rest: 0.42 },
    ].flatMap(({ share, tall, near, rest }) =>
      [-1, 1].flatMap((side) =>
        [0, 1, 2].map((index) => {
          const angle = ((side * (14 + 24 * index) + side * 14 * share) * Math.PI) / 180;
          const long = tall * (1 - 0.24 * index) * Math.max(arch(share), share > 0.5 ? rest : 0);
          return {
            x: side * (near + 26 * share) + (long / 2) * Math.sin(angle),
            y: -DEEP + 8 - (long / 2) * Math.cos(angle),
            w: 44 - 6 * index,
            h: long,
            turn: (angle * 180) / Math.PI,
            shape: "polygon(50% 0,100% 100%,0 100%)",
            fill: WATER,
            fade: long > 0 ? 1 : 0,
          };
        }),
      ),
    );
    return [
      ...splashes,
      {
        x: 0,
        y: -(DEEP * flood) / 2,
        w: 430,
        h: DEEP * flood,
        lean: 22.62,
        fill: WATER,
        front: true,
      },
    ];
  },
} satisfies Party;
