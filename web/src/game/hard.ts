/** The hard challenges: one for each section of the path, and one for each week. */
import params from "../../../shared/params.json";
import { accuracyOf, type Run } from "../model";
import { addDays, mondayOf, weekOf } from "./calendar";

export interface Hard {
  /** Where its run is typed, such as `hard:it.home` or `hard:it.2026-W52`. */
  readonly place: string;
  /** Its pause has been given: typing it again gives nothing. */
  readonly won: boolean;
}

/**
 * What a run gives a pause for: a section, such as `it.home`, or a week, such as `2026-W52`. Each
 * gives one, and a week gives only one whatever the languages in which it is typed.
 */
export function hardWonBy(run: Run): string | undefined {
  if (!run.place.startsWith("hard:") || accuracyOf(run.score) < params.hard.accuracy) {
    return undefined;
  }
  const subject = run.place.slice("hard:".length);
  const week = /\.(\d{4}-W\d\d)$/u.exec(subject)?.[1];
  if (!week) return subject;
  // Whoever opened it on Sunday evening may type it after midnight.
  return week === weekOf(run.day) || week === weekOf(addDays(run.day, -1)) ? week : undefined;
}

/** The one of a week: its page is that of the challenges, not the path. */
export const isWeekly = (place: string): boolean => /^hard:[^.]+\.\d{4}-W\d\d$/u.test(place);

const isWon = (runs: readonly Run[], subject: string) =>
  runs.some((run) => hardWonBy(run) === subject);

/** The one of this week, the same for everybody. `until` is its last day. */
export function hardOfWeek(
  runs: readonly Run[],
  language: string,
  today: string,
): Hard & { readonly week: string; readonly until: string } {
  const week = weekOf(today);
  return {
    place: `hard:${language}.${week}`,
    won: isWon(runs, week),
    week,
    until: addDays(mondayOf(today), 6),
  };
}

/** The one at the end of a section, such as `it.home`. */
export const hardOfSection = (runs: readonly Run[], section: string): Hard => ({
  place: `hard:${section}`,
  won: isWon(runs, section),
});
