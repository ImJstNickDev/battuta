/** Where a path begins for whoever already types, from the lines that they have just typed. */
import params from "../../../../shared/params.json" with { type: "json" };
import type { Course, Unit } from "../../learn/types";
import { accuracyOf, LETTERS_IN_A_WORD, type Score, speedOf } from "../../model";

const { start } = params;

export const wordsOf = (score: Score): number => Math.round(speedOf(score) / LETTERS_IN_A_WORD);

/** Most of the letters are right: below that, a speed says nothing. */
export const makesSense = (score: Score): boolean => accuracyOf(score) >= start.sense;

/** Slower than this, the letters come first whatever the eyes do: a second line would say nothing. */
export const isSlow = (score: Score): boolean =>
  speedOf(score) < start.speed * LETTERS_IN_A_WORD || !makesSense(score);

/**
 * What two lines say, one typed as always and one with the hands covered, if it was finished.
 *
 * `slow`: the letters come first. `eyes`: quick, but only when looking at the keys. `slips`:
 * without looking, with too many wrong letters. `ready`: nothing to learn about the letters.
 */
export type Verdict = "slow" | "eyes" | "slips" | "ready";

export function verdictOf(usual: Score, covered?: Score): Verdict {
  if (isSlow(usual)) return "slow";
  if (!covered || !makesSense(covered)) return "eyes";
  if (speedOf(covered) < start.kept * speedOf(usual)) return "eyes";
  return accuracyOf(covered) < start.accuracy ? "slips" : "ready";
}

/** The first unit after the ones that teach the letters. */
export function afterLetters({ sections, units }: Course): Unit | undefined {
  const letters = "abcdefghijklmnopqrstuvwxyz";
  const taught = units.find(({ known }) => Array.from(letters).every((one) => known.has(one)));
  const section = sections.findIndex(({ id }) => id === taught?.group);
  return sections[section + 1]?.units[0];
}
