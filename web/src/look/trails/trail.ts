import type { Piece } from "../scene/pieces";
import type { Jump } from "../scene/jump";
import type { Point } from "../stairs";

/** What the ball leaves behind, or another way to jump. It lands in the same place, on time. */
export interface Trail {
  readonly jump?: Jump;
  /**
   * The pieces at a moment: from 0 to 1 the ball jumps, and before 2 everything has gone. `at` says
   * where the ball touches after a share of the jump, and `tall` how tall it is: on the road
   * something else jumps.
   */
  readonly draw?: (now: number, at: (share: number) => Point, tall?: number) => readonly Piece[];
  /** The moment to show to whoever wants nothing to move, if it is not the landing. */
  readonly best?: number;
  /** The moment to show in the shop, where the ball is drawn in the same picture. */
  readonly flying?: number;
}
