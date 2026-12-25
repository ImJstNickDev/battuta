import { replay } from "../engine/replay";
import { characters, isBlank } from "../engine/typing";
import type { Run, Stroke } from "../model";

/** The letters missed in a run, each with the one before it: the worst first. */
export function pairsMissed(
  { lines, glue, manner }: Pick<Run, "lines" | "glue" | "manner">,
  strokes: readonly Stroke[],
): readonly string[] {
  const text = lines.join(glue);
  const { slipped } = replay(text, manner, strokes, glue);
  const cells = characters(text);
  const times = new Map<string, number>();
  for (const [at, letter] of cells.entries()) {
    const pair = `${cells[at - 1] ?? " "}${letter}`.replaceAll("\n", " ");
    if (slipped[at] && !isBlank(letter)) times.set(pair, (times.get(pair) ?? 0) + 1);
  }
  return [...times].toSorted(([, a], [, b]) => b - a).map(([pair]) => pair);
}
