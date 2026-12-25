import { arch, between, part } from "../scene/pieces";
import type { Trail } from "./trail";

/** Two low hops on the step where it is, then the high one that climbs. */
const HOPS = [
  { from: 0, to: 0.175, up: 0.3, reach: [0, 0.08] },
  { from: 0.175, to: 0.4, up: 0.44, reach: [0.08, 0.16] },
  { from: 0.4, to: 1, up: 1.2, reach: [0.16, 1] },
] as const;

export default {
  jump(share) {
    const hop = HOPS.find(({ to }) => share < to) ?? HOPS[2];
    const [air, last] = [part(share, hop.from, hop.to), hop === HOPS[2]];
    return [between(hop.reach[0], hop.reach[1], air), last ? air : 0, hop.up * arch(air)];
  },
} satisfies Trail;
