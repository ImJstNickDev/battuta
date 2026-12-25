import type { Piece } from "../scene/pieces";

/** Where the ball is, from the place where it landed. Up is negative. */
export interface Pose {
  readonly x?: number;
  readonly y?: number;
}

/** What happens after a stop with three stars. It stands on the white step, 470 wide and 430 high. */
export interface Party {
  /** Milliseconds. */
  readonly time: number;
  /** When the ball takes the points, as a share of the time. */
  readonly grown: number;
  readonly ball?: (now: number) => Pose;
  /** The moment to show to whoever wants nothing to move, if it is not the last. */
  readonly best?: number;
  /** The pieces at a moment, from 0 to 1. The last ones stay. */
  readonly draw: (now: number, line: string) => readonly Piece[];
}
