/** Mistakes as they were made: the word that was there, and what came out. Pure. */
import { replay } from "../../engine/replay";
import { characters, isBlank } from "../../engine/typing";
import { type Mistake, slipsOf } from "../../metrics/run";
import type { Run, Stroke } from "../../model";

export interface Example {
  readonly run: string;
  readonly kind: Mistake;
  /** The letter that was wrong, and the key instead of it. */
  readonly letter: string;
  readonly key: string;
  readonly wanted: string;
  readonly typed: string;
}

/** What is only marks says nothing to whoever reads it here. */
const WORD = /\p{L}{2}/u;
/** Words longer than this would not fit in a row. */
const LONGEST = 16;

export function examplesOf(run: Run, strokes: readonly Stroke[]): readonly Example[] {
  const { lines, glue, manner } = run;
  const text = lines.join(glue);
  const cells = characters(text);
  const { presses, slipped } = replay(text, manner, strokes, glue);
  return slipsOf(presses, cells, slipped, manner === "flow").flatMap(({ cell, kind, key }) => {
    const [before, after] = [cells.slice(0, cell), cells.slice(cell)];
    const from = before.findLastIndex(isBlank) + 1;
    const blank = after.findIndex(isBlank);
    const word = cells.slice(from, blank < 0 ? cells.length : cell + blank);
    const at = cell - from;
    // A space instead of a letter, or the other way round, is not seen well inside one word.
    if (at >= word.length || !WORD.test(word.join("")) || word.length > LONGEST || isBlank(key))
      return [];
    const letter = word[at] ?? "";
    const typed = {
      key: () => word.with(at, key),
      capital: () => word.with(at, key),
      skipped: () => word.toSpliced(at, 1),
      added: () => word.toSpliced(at, 0, key),
      doubled: () => word.toSpliced(at, 0, key),
      swapped: () => word.toSpliced(at, 2, key, letter),
    }[kind]();
    if (kind === "swapped" && at + 1 >= word.length) return [];
    return [{ run: run.id, kind, letter, key, ...bare(word, typed) }];
  });
}

const MARK = /^[^\p{L}\p{N}]/u;

/** Without the marks around the word: what counts is what is different. */
function bare(wanted: readonly string[], typed: readonly string[]) {
  const both = (at: number) => {
    const mark = wanted.at(at);
    return mark !== undefined && mark === typed.at(at) && MARK.test(mark);
  };
  let [start, end] = [0, 0];
  while (both(start)) start++;
  while (both(-1 - end)) end++;
  const cut = (word: readonly string[]) => word.slice(start, word.length - end).join("");
  return { wanted: cut(wanted), typed: cut(typed) };
}
