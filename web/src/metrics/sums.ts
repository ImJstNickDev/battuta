/** Many runs in one: months that are over never change, so a year is a dozen of these. */
import {
  addLetter,
  addPair,
  addWord,
  addWrong,
  CAUSES,
  type LetterRow,
  MISTAKES,
  noLost,
  noMistakes,
  type Numbers,
  type PairRow,
  type WordRow,
  type WrongRow,
} from "./run";

/**
 * The runs of every period, apart for each keyboard and for what they are good for. Without
 * `periodOf`, by month. Advice wants the runs themselves: it asks whether they agree.
 */
export function sumsOf(
  numbers: readonly Numbers[],
  periodOf = (day: string) => day.slice(0, 7),
): Numbers[] {
  const groups = Map.groupBy(numbers, ({ day, layout, sort, touch, lost }) =>
    // Coarse clocks stay apart too: rhythm wants only the fine ones. So do the runs without a pace:
    // nobody knows what was lost in them, and their minutes would make the others look better.
    [periodOf(day), layout, sort, touch ? "fine" : "coarse", lost ? "timed" : "bare"].join(" "),
  );
  return [...groups].flatMap(([id, group]) => (group[0] ? [sumOf(id, group[0], group)] : []));
}

function sumOf(id: string, first: Numbers, group: readonly Numbers[]): Numbers {
  const pairs = new Map<string, PairRow>();
  const letters = new Map<string, LetterRow>();
  const wrong = new Map<string, WrongRow>();
  const words = new Map<string, WordRow>();
  const quarters: [number, number][] = [];
  const lost = noLost();
  const mistakes = noMistakes();
  let [typed, right, kept, pressed, time, paces] = [0, 0, 0, 0, 0, 0];
  let [noticed, unseen, before] = [0, 0, 0];
  let [presses, logs, squares] = [0, 0, 0];
  let [touched, overlapping, down] = [0, 0, 0];
  for (const one of group) {
    typed += one.typed;
    right += one.right;
    kept += one.kept;
    pressed += one.pressed;
    time += one.time;
    noticed += one.noticed[0];
    unseen += one.noticed[1];
    before += one.noticed[2];
    presses += one.spread[0];
    logs += one.spread[1];
    squares += one.spread[2];
    if (one.pace > 0) paces += one.spread[0] * Math.log(one.pace);
    touched += one.touch?.[0] ?? 0;
    overlapping += one.touch?.[1] ?? 0;
    down += one.touch?.[2] ?? 0;
    for (const kind of MISTAKES) mistakes[kind] += one.mistakes[kind];
    for (const cause of CAUSES) {
      lost[cause][0] += one.lost?.[cause][0] ?? 0;
      lost[cause][1] += one.lost?.[cause][1] ?? 0;
    }
    for (const row of one.pairs) addPair(pairs, ...row);
    for (const row of one.letters) addLetter(letters, ...row);
    for (const row of one.wrong) addWrong(wrong, ...row);
    for (const row of one.words) addWord(words, ...row);
    one.quarters.forEach(([gone, ms], index) => {
      const quarter = (quarters[index] ??= [0, 0]);
      quarter[0] += gone;
      quarter[1] += ms;
    });
  }
  return {
    ...first,
    id,
    typed,
    right,
    kept,
    pressed,
    time,
    quarters,
    pace: presses > 0 ? Math.exp(paces / presses) : first.pace,
    ...(first.lost && { lost }),
    mistakes,
    wrong: [...wrong.values()],
    noticed: [noticed, unseen, before],
    pairs: [...pairs.values()],
    letters: [...letters.values()],
    words: [...words.values()],
    spread: [presses, logs, squares],
    ...(first.touch && { touch: [touched, overlapping, down] }),
  };
}
