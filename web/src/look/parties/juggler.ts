import { arch, between, part, slow } from "../scene/pieces";
import type { Party, Pose } from "./party";

const TIME = 1700;
/** One throw, as a share of the time, and how many before they rest. */
const THROW = 0.21;
const REACH = 118;

/** A cascade: each is thrown from one side to the other, one after the other. */
function toss(now: number, late: number, end: number): Required<Pose> {
  const start = 0.06 + 0.14 * late;
  const count = Math.floor((now - start) / THROW);
  const throws = 3;
  const sideOf = (index: number) => (index % 2 ? 1 : -1) * (late % 2 ? -1 : 1);
  if (now < start) {
    const come = slow(part(now, 0, start));
    return { x: between(late ? end : 0, REACH * sideOf(0), come), y: -20 * arch(come) };
  }
  if (count >= throws) return { x: end, y: 0 };
  const air = (now - start) / THROW - count;
  const to = count === throws - 1 ? end : REACH * sideOf(count + 1);
  return { x: between(REACH * sideOf(count), to, air), y: -290 * arch(air) };
}

export default {
  time: TIME,
  grown: 0.7,
  best: 0.71,
  ball: (now) => toss(now, 0, 0),
  draw: (now) =>
    [1, 2].map((late) => {
      const { x, y } = toss(now, late, late === 1 ? -150 : 150);
      const size = 60 * slow(part(now, 0, 0.08));
      return {
        x,
        y: y - size / 2,
        w: size,
        h: size,
        shape: "circle(50%)",
        fill: late === 1 ? "light-dark(#d14a86, #ee82b0)" : "light-dark(#e8590c, #ff9a4a)",
      };
    }),
} satisfies Party;
