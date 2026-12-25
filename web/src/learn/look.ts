/**
 * How much somebody looks at the keys: a line typed as usual, then one with the hands covered. The
 * first visit asks for them, and the page of free practice whenever somebody wants: `start:it`, then
 * `start:it.covered`. Neither says how fast somebody types here.
 */
import { accuracyOf, type Run, type Score, speedOf } from "../model";
import params from "../../../shared/params.json" with { type: "json" };

export const lookPlace = (language: string): string => `start:${language}`;
export const coveredPlace = (language: string): string => `${lookPlace(language)}.covered`;

/** Version 0.9.0 had a speed test with the hands covered, `test:60s.sentences.covered`: those runs stay. */
export const isLook = (place: string): boolean => /^(?:start:|test:.*\.covered\b)/u.test(place);

/** Without what was typed with the hands covered: those mistakes and times are not the usual ones. */
export const typedAsUsual = <One extends Pick<Run, "place">>(runs: readonly One[]): One[] =>
  runs.filter(({ place }) => !/\.covered\b/u.test(place));

/** Most of the letters are right: below that, a speed says nothing. */
export const makesSense = (score: Score): boolean => accuracyOf(score) >= params.start.sense;

/** The part of the usual speed that is left with the hands covered, to the hundredth: 1 is all. */
export const leftOf = (usual: Score, covered: Score): number =>
  Math.min(1, Math.round((100 * speedOf(covered)) / speedOf(usual)) / 100);

export interface Look {
  readonly usual: Run;
  /** Missing when somebody could not finish it. */
  readonly covered?: Run;
}

/** The same for a try. Nothing when a line is missing, or has too many wrong letters. */
export const shareOf = ({ usual, covered }: Look): number | undefined =>
  covered && makesSense(usual.score) && makesSense(covered.score)
    ? leftOf(usual.score, covered.score)
    : undefined;

/** Every time that somebody has tried, the first one first. */
export function looksOf(runs: readonly Run[], language: string): readonly Look[] {
  const looks: Look[] = [];
  let usual: Run | undefined;
  for (const run of runs) {
    if (run.place === lookPlace(language)) looks.push({ usual: (usual = run) });
    else {
      // Anything else between the two lines, and they are not one try.
      if (usual && run.place === coveredPlace(language))
        looks.splice(-1, 1, { usual, covered: run });
      usual = undefined;
    }
  }
  return looks;
}
