/**
 * The emblems of the ranks. The metronome is the emblem: everything stands on the slope of the
 * steps, in a square of 96 parts. DESIGN.md says what the parts mean.
 */
import type { Standing } from "../game/types";
import { LEAN } from "./stairs";

export interface Piece {
  readonly kind: "ground" | "blades" | "arm" | "base" | "body" | "body white" | "shade" | "block";
  readonly d: string;
  /** Its colour, as an index of `TONES`. */
  readonly tone: number;
  /** Its place among the pairs of blades, or among the blocks, from the ground up. */
  readonly nth?: number | undefined;
}

/** One for each rank, from cold to hot, then the others. None is red: red is a wrong letter. */
export const TONES = [
  "light-dark(#604d64, #7a788a)",
  "light-dark(#0a7e51, #3c914e)",
  "light-dark(#2372b9, #1a7bbd)",
  "light-dark(#4a28bd, #6b78f2)",
  "light-dark(#9a35ea, #bb50d2)",
  "light-dark(#c62a8a, #e2359a)",
  "light-dark(#b84a00, #c76111)",
  "light-dark(#00606b, #45bfcb)",
  "light-dark(#ffffff, #f7e9e3)",
  // The side in the shade: the same colour, darker.
  "#0004",
  "var(--ground)",
] as const;
const PETROL = 7;
const WHITE = 8;
const SHADE = 9;
const GROUND = 10;

/** Prestissimo: white, with a ball at the top, and the colours of the climb on its blades. */
export const LAST = 7;

/**
 * Top and foot of the body, top of the arm, half the base, how thick and how far apart the blades
 * are, then how long each is, from the ground up. The blades of Allegro get shorter as they go up,
 * and those of Vivace open like a crown: also in one colour, and small, these two are not the same.
 */
const RANKS: readonly (readonly [number, number, number, number, number, number, ...number[]])[] = [
  [42, 94, 28, 0, 0, 0],
  [30, 81, 13, 38, 0, 0],
  [24, 81, 7, 38, 12, 18, 28],
  [24, 81, 7, 38, 12, 18, 26, 29],
  [24, 81, 5, 38, 12, 20, 27, 23, 18],
  [24, 81, 2, 47, 13.5, 20, 27, 46, 34],
  [24, 81, 2, 47, 9.8, 15, 29, 42, 42, 27],
  [33, 81, 12, 47, 9.8, 14.6, 29, 42, 45, 32],
];

const write = (corners: number[]) => `M${corners.map((one) => one.toFixed(1)).join(" ")}z`;

/**
 * A flat shape between two heights, from where its sides stand below. A side leans to the right as
 * it goes up, or to the left with -1.
 */
function cut(low: number, high: number, left: number, right: number, a = 1, b = -1): string {
  const lean = (low - high) * LEAN;
  return write([left, low, right, low, right + b * lean, high, left + a * lean, high]);
}

/** From the back to the front. */
export function drawingOf({ rank, division }: Standing): Piece[] {
  const [top, foot, peak, base, thick, apart, ...blades] = RANKS[rank]!;
  const last = rank === LAST;
  /** The foot of the arm, which leans like the steps and cuts the body in two. */
  const arm = last ? 77.1 : 68.5;

  const pieces = blades.map((long, nth): Piece => {
    const y = 78 - nth * apart;
    const x = 11 + (foot - y) * LEAN;
    const tip = x - long * LEAN;
    const up = thick * 1.2;
    const blade = [x, y, tip, y - long, tip + thick, y - long, x + up * LEAN, y - up];
    return {
      kind: "blades",
      d: write(blade) + write(blade.map((one, at) => (at % 2 === 0 ? 96 - one : one))),
      // From Vivace on, some keep the colour of the rank before. The last ones climb from blue.
      tone: last ? nth + (nth > 0 ? 3 : 2) : rank > 4 && (nth + rank) % 2 === 0 ? rank - 1 : rank,
      nth,
    };
  });
  const add = (kind: Piece["kind"], d: string, tone = rank, nth?: number) =>
    pieces.push({ kind, d, tone, nth });

  // It goes on behind the body, for when it swings.
  if (!last) add("arm", cut(foot - 14, peak, arm - 11.8, arm - 5.8, -1));
  if (base > 0) add("base", cut(94, 86, 48 - base, 48 + base));
  const body = cut(foot, top, 15, 81);
  if (last) {
    add("body white", body, WHITE);
    add("arm", `${cut(foot, peak, arm - 5, arm, -1)}M45.9 1.7a10.3 10.3 0 1 0 .1 0z`, PETROL);
  } else {
    add("body", body);
    add("shade", cut(foot, top, arm, 81, -1), SHADE);
    for (let nth = 0; nth <= division; nth++) {
      const up = 4 + 15.5 * nth;
      const x = arm - up * LEAN;
      add("block", cut(foot - up, foot - up - 11.5, x - 10, x + 10, -1), WHITE, nth);
    }
  }

  // Around everything, and between the ball and the blades: where the page is white, or petrol, the
  // emblem has its ground with it. Elsewhere nobody sees it.
  const d = pieces.map((piece) => piece.d).join("") + (last ? cut(40, 4, 34, 62, -1, 1) : "");
  return [{ kind: "ground", d, tone: GROUND }, ...pieces];
}
