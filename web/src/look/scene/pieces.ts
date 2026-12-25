/** What trails and celebrations are made of: flat pieces, placed again for every frame. */
import type { Point } from "../stairs";

/**
 * One flat piece. Lengths are in design pixels, from where the ball stands: up is negative. A look
 * always gives the same pieces in the same order, and hides the ones it does not need.
 */
export interface Piece {
  /** The middle of its box. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** A colour, or any background. */
  readonly fill: string;
  /** A clip path in shares of the box, or `ball`: who jumps, always of one size. Without it, all of it. */
  readonly shape?: string;
  /** Degrees. */
  readonly turn?: number;
  readonly lean?: number;
  readonly fade?: number;
  /** Before the ball, not behind it. */
  readonly front?: boolean;
  /** A letter in place of a shape, as high as the box. */
  readonly text?: string;
}

/** Half of the ball, and half of it once it has the points. */
export const RADIUS = 46;
export const GROWN = 82;

/** The slope of everything here, in degrees. */
export const SLOPE = 22.62;

const polygon = (points: readonly Point[]) =>
  `polygon(${points.map(([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}%`).join()})`;

export const DISC = "circle(50%)";
export const DIAMOND = "polygon(50% 0,100% 50%,50% 100%,0 50%)";
/** A bar whose narrow end is at the left. */
export const SPIKE = "polygon(0 50%,100% 0,100% 100%)";

/** `arms` crossed bars, each as thick as this share of the box. */
export function crossed(arms: number, thick: number): string {
  const half = Math.PI / (2 * arms);
  const side = thick / 2;
  const reach = Math.sqrt(2500 - side * side);
  const notch = side / Math.sin(half);
  return polygon(
    Array.from({ length: 2 * arms }, (_, arm) => 2 * half * arm).flatMap((angle) => {
      const [along, across] = [Math.cos(angle), Math.sin(angle)];
      return [
        [50 + reach * along + side * across, 50 + reach * across - side * along],
        [50 + reach * along - side * across, 50 + reach * across + side * along],
        [50 + notch * Math.cos(angle + half), 50 + notch * Math.sin(angle + half)],
      ] satisfies Point[];
    }),
  );
}

/** How much of the time between two moments has passed, from 0 to 1. */
export const part = (now: number, from: number, to: number) =>
  Math.min(1, Math.max(0, (now - from) / (to - from)));

export const between = (from: number, to: number, share: number) => from + (to - from) * share;

/** Starts at once and slows down. */
export const slow = (share: number) => 1 - (1 - share) ** 3;
/** Starts slowly, as what falls. */
export const fall = (share: number) => share * share;
/** Slow at both ends. */
export const smooth = (share: number) => share * share * (3 - 2 * share);
/** Goes a little too far, then back. */
export const spring = (share: number) => 1 + 2.7 * (share - 1) ** 3 + 1.7 * (share - 1) ** 2;
/** Up and down again: 1 at the half. */
export const arch = (share: number) => 4 * share * (1 - share);

/** Always the same number from 0 to 1 for the same place in a row: nothing here is left to chance. */
export const spread = (index: number) => (0.5 + index * 0.618_034) % 1;
