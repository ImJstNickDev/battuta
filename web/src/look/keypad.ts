/** The digits on the right of a big keyboard, for one hand alone. `Keypad.svelte` draws it. */
import { type Finger, gripOn, isThumb } from "../learn/layouts";
import type { Layout } from "../learn/types";
import {
  type Curve,
  covers,
  knuckleOf,
  reach,
  type Side,
  sidesOf,
  tipAtHome,
  tipOf,
  U,
} from "./hands";
import type { Point } from "./stairs";

/** The space between two numbers comes from Enter. */
export const PAD_KEYS = "0 1 2 3 4 5 6 7 8 9 \n".split(" ");

export const isDigit = (key: string | undefined): key is string => /^\d$/u.test(key ?? "");

/** From the 0 to Enter, the five fingers of a hand: the three in the middle have a column each. */
const laneOf = (key: string): number =>
  key === "0" ? 0 : key === "\n" ? 4 : 1 + ((Number(key) - 1) % 3);

/** The keypad is at the right, and so is its hand, for whoever has two. */
const firstOf = (layout: Pick<Layout, "out">) => (gripOn(layout).alone === "left" ? 0 : 5);

/** The right index finger has 1, 4 and 7, the thumb the 0. In a left hand the little finger has that. */
export function padFinger(layout: Pick<Layout, "out">, key: string): Finger {
  const first = firstOf(layout);
  const wanted = first + laneOf(key);
  const near = (one: Finger) => Math.abs(one - wanted);
  const own = gripOn(layout).fingers.filter(
    (one) => one >= first && one < first + 5 && !(isDigit(key) && key !== "0" && isThumb(one)),
  );
  // Of two that are as near, the one closer to the index.
  if (first === 0) own.reverse();
  return own.reduce((best, one) => (near(one) < near(best) ? one : best));
}

export interface Pad {
  /** How far the keys stand from where the right hand has them. */
  readonly by: number;
  readonly hand: Side;
  readonly place: (key: string) => Point;
  /** The fingers that rest: 4, 5 and 6 are under them, and a thumb lies on its key. */
  readonly resting: ReadonlyMap<Finger, Curve>;
  /** How far the hand goes for a key that is too far for its finger. */
  readonly move: (key: string) => number;
  /** The way of a finger to its key, in the hand that has moved. */
  readonly reach: (key: string) => Curve;
}

export function padOf(layout: Pick<Layout, "out">): Pad {
  const first = firstOf(layout);
  const sides = sidesOf(gripOn(layout));
  const hand = sides.at(-1);
  const [known] = hand?.fingers ?? [];
  if (!hand || !known) throw new Error("A hand has a finger");
  const [finger, rest] = [...hand.fingers].find(([one]) => !isThumb(one)) ?? known;
  /** Where the 4 is, whoever strikes it. */
  const from = tipOf(rest)[0] - (finger - first - 1) * U;
  const place = (key: string): Point => {
    // Beside the finger that has the 4, not behind it.
    if (key === "0") return [from - 44, 2 * U];
    if (key === "\n") return [from + 3 * U, first === 0 ? 2 * U : U];
    return [from + (laneOf(key) - 1) * U, (2 - Math.ceil(Number(key) / 3)) * U];
  };
  const homeOf = (one: Finger) => hand.fingers.get(one) ?? rest;
  const curve = (one: Finger, key: string, moved = 0): Curve => {
    const [x, y] = place(key);
    return reach(one, homeOf(one), [x - moved, y]);
  };
  const move = (key: string): number => {
    const one = padFinger(layout, key);
    if (isThumb(one)) return 0;
    const [x, y] = place(key);
    const far = x - knuckleOf(homeOf(one));
    // A finger that bends has little to reach with.
    const most = y > 0 ? 45 : 100;
    return far - Math.min(Math.max(far, -most), most);
  };
  return {
    by: from - tipAtHome(6)[0],
    hand,
    place,
    resting: new Map(
      [...hand.fingers].map(([one, home]) => [
        one,
        isThumb(one) ? curve(one, first === 0 ? "\n" : "0") : home,
      ]),
    ),
    move,
    reach: (key) => curve(padFinger(layout, key), key, move(key)),
  };
}

/** Digits that the finger that strikes would cut: they would look like more to press. */
export const underneath = ({ place, move, reach: way }: Pad, press: string): string =>
  PAD_KEYS.filter((key) => {
    const [x, y] = place(key);
    return key !== press && isDigit(key) && covers(way(press), [x - move(press), y]);
  }).join("");
