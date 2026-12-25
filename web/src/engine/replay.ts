/** Types a key log again on an empty text. Every number of the app comes from here. */
import params from "../../../shared/params.json";
import { ERASE, ERASE_WORD, type Glue, type Manner, type Score, type Stroke } from "../model";
import { CORRECTED, type Deed, type Mark, RIGHT, Typing } from "./typing";

/** What one press did. */
export interface Press extends Deed {
  readonly stroke: Stroke;
}

export interface Replay {
  readonly presses: readonly Press[];
  /** How every letter ended. */
  readonly marks: readonly Mark[];
  /** Letters wrong at the first strike, corrected or not. */
  readonly slipped: readonly boolean[];
  /** Letters reached. The indentation of code is not made of letters. */
  readonly reached: number;
}

export function press(typing: Typing, { key }: Stroke): void {
  if (key === ERASE) typing.erase();
  else if (key === ERASE_WORD) typing.eraseWord();
  else typing.type(key);
}

/** `text` is the lines of the run joined by its glue. */
export function replay(
  text: string,
  manner: Manner,
  strokes: readonly Stroke[],
  glue: Glue = " ",
): Replay {
  const typing = new Typing(text, manner, glue);
  for (const stroke of strokes) press(typing, stroke);
  return {
    // A press is known for good only at the end: later ones can explain it.
    presses: typing.presses.map(({ cell, did }, index) => {
      const stroke = strokes[index];
      if (!stroke) throw new Error("a press without its stroke");
      return { stroke, cell, did };
    }),
    marks: typing.cells.map((_, index) => typing.mark(index)),
    slipped: typing.cells.map((_, index) => typing.slipped(index)),
    reached: typing.reached,
  };
}

/** From the first press to the last, without the part of each pause that is too long to count. */
function timeOf(strokes: readonly Stroke[]): number {
  // In tenths of a millisecond, whole numbers: the server has to find the same sum.
  const longest = params.typing.longestPause * 10;
  let sum = 0;
  let before = strokes[0]?.at ?? 0;
  for (const { at } of strokes) {
    sum += Math.min(Math.max(Math.round((at - before) * 10), 0), longest);
    before = at;
  }
  return sum / 10;
}

export function scoreOf(
  text: string,
  manner: Manner,
  strokes: readonly Stroke[],
  glue: Glue = " ",
): Score {
  const { marks, slipped, reached } = replay(text, manner, strokes, glue);
  return {
    version: 1,
    typed: reached,
    right: reached - slipped.filter(Boolean).length,
    kept: marks.filter((mark) => mark === RIGHT || mark === CORRECTED).length,
    time: timeOf(strokes),
  };
}
