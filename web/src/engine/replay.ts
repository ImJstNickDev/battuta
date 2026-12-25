/** Types a key log again on an empty text. Every number of the app comes from here. */
import type { Manner, Score, Stroke } from "../model";
import type { Mark } from "./typing";

/** What one press did. */
export interface Press {
  readonly stroke: Stroke;
  /** The letter that it was meant for, or -1 when the text was over. */
  readonly cell: number;
  /** `held` is a wrong press that did not move the ball. */
  readonly did: "right" | "wrong" | "held" | "erased";
}

export interface Replay {
  readonly presses: readonly Press[];
  /** How every letter ended. */
  readonly marks: readonly Mark[];
  /** Letters wrong at the first strike, corrected or not. */
  readonly slipped: readonly boolean[];
  /** Letters reached. */
  readonly reached: number;
}

export function replay(text: string, manner: Manner, strokes: readonly Stroke[]): Replay {
  throw new Error(`not written yet: ${text} ${manner} ${strokes.length}`);
}

export function scoreOf(text: string, manner: Manner, strokes: readonly Stroke[]): Score {
  throw new Error(`not written yet: ${text} ${manner} ${strokes.length}`);
}
