/** How much typing some runs are. Pure. */
import { addDays, mondayOf } from "../../game/calendar";
import { chordsFor } from "../../learn/layouts";
import type { Layout } from "../../learn/types";
import type { Run } from "../../model";

export interface Day {
  /** The day, or the Monday of a week. */
  readonly day: string;
  readonly minutes: number;
  readonly runs: number;
}

const MINUTE = 60_000;
/** More columns than this would be hairs. */
const COLUMNS = 45;

export const minutesOf = (runs: readonly Run[]): number =>
  runs.reduce((sum, { score }) => sum + score.time, 0) / MINUTE;

export const daysOf = (runs: readonly Run[]): number => new Set(runs.map(({ day }) => day)).size;

/** The day with the most typing, the latest of those that are alike. */
export function longestOf(runs: readonly Run[]): Pick<Day, "day" | "minutes"> | undefined {
  return [...Map.groupBy(runs, ({ day }) => day)]
    .map(([day, some]) => ({ day, minutes: minutesOf(some) }))
    .toSorted((one, two) => two.minutes - one.minutes || (one.day < two.day ? 1 : -1))[0];
}

/** How many keys give these characters. Space, Enter and Shift are on every keyboard: not counted. */
export function keysFor(layout: Layout, known: Iterable<string>): number {
  const codes = [...known].flatMap((one) => chordsFor(layout, one).map(({ code }) => code));
  return new Set(codes.filter((code) => layout.keys[code])).size;
}

const firstOf = (runs: readonly Run[], today: string) =>
  runs.reduce((least, { day }) => (day < least ? day : least), today);

/** Whether the days are too many, and a column is a week. */
export const isWeekly = (runs: readonly Run[], today: string): boolean =>
  addDays(firstOf(runs, today), COLUMNS) < today;

/** Every day from the first run to today, the empty ones too, or every week. */
export function columnsOf(runs: readonly Run[], today: string): readonly Day[] {
  const first = firstOf(runs, today);
  const whole = isWeekly(runs, today);
  const placeOf = whole ? mondayOf : (day: string) => day;
  const by = Map.groupBy(runs, ({ day }) => placeOf(day));
  const columns: Day[] = [];
  for (let day = placeOf(first); day <= today; day = addDays(day, whole ? 7 : 1)) {
    const some = by.get(day) ?? [];
    columns.push({ day, minutes: minutesOf(some), runs: some.length });
  }
  return columns;
}
