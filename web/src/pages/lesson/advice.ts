/** What can be done better, only when the numbers say it clearly. Pure. */
import { replay } from "../../engine/replay";
import { characters, isBlank } from "../../engine/typing";
import { accuracyOf, type Run, speedOf, type Stroke } from "../../model";

export type Advice =
  | {
      readonly kind: "letter";
      readonly letter: string;
      readonly times: number;
      readonly all: number;
    }
  | { readonly kind: "hurry"; readonly count: number }
  | { readonly kind: "pauses" };

/** A letter says something once it has slipped so many times, and so large a share of them. */
const [TIMES, SHARE] = [3, 0.3];
const HURRY = { faster: 1.15, under: 90 };
/** So many times the usual beat is a pause, and so large a share of the time is too much of them. */
const PAUSES = { beats: 5, share: 0.25, typed: 80 };

/** `reading`: a real text, where the eyes can be ahead of the hands. */
export function adviceFor(
  { lines, glue, manner, score }: Run,
  strokes: readonly Stroke[],
  usual: number,
  reading: boolean,
): Advice | undefined {
  const cells = characters(lines.join(glue));
  const { slipped, reached } = replay(lines.join(glue), manner, strokes, glue);
  const letters = new Map<string, { times: number; all: number }>();
  cells.slice(0, reached).forEach((cell, at) => {
    if (isBlank(cell)) return;
    const letter = letters.get(cell) ?? { times: 0, all: 0 };
    letter.all += 1;
    if (slipped[at]) letter.times += 1;
    letters.set(cell, letter);
  });
  const [worst] = [...letters]
    .filter(([, { times, all }]) => times >= TIMES && times >= SHARE * all)
    .toSorted(([, a], [, b]) => b.times / b.all - a.times / a.all || b.times - a.times);
  if (worst) return { kind: "letter", letter: worst[0], ...worst[1] };

  if (accuracyOf(score) < HURRY.under)
    return speedOf(score) > HURRY.faster * usual
      ? { kind: "hurry", count: score.typed - score.right }
      : undefined;

  if (!reading || score.typed < PAUSES.typed) return undefined;
  const long = (PAUSES.beats * 60_000) / Math.max(1, usual);
  const gaps = strokes.slice(1).map(({ at }, index) => at - (strokes[index]?.at ?? 0));
  const all = gaps.reduce((sum, gap) => sum + gap, 0);
  const still = gaps.reduce((sum, gap) => sum + (gap > long ? gap : 0), 0);
  return still > PAUSES.share * all ? { kind: "pauses" } : undefined;
}
