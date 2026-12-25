/**
 * Half of the slow pairs have no exercises, on purpose, for two weeks: only beside them can the
 * others tell whether exercises are of any use. Then the halves are drawn again, without looking at
 * the ones before: pairs that simply took turns would be known better or worse from the turn before,
 * and that alone would look like a gain.
 */
import params from "../../../shared/params.json" with { type: "json" };
import { addDays, daysBetween } from "../game/calendar";
import { hash } from "./random";

const { days } = params.compare;
/** A Monday, so that all of them begin on one. */
const FIRST = "2026-01-05";

/** The turn that a day belongs to: the same on every device. */
export const turnOf = (day: string): number => Math.floor(daysBetween(FIRST, day) / days);

export const lastDayOf = (turn: number): string => addDays(FIRST, days * (turn + 1) - 1);

/** Whether a pair is left without exercises during a turn. */
export const isLeft = (pair: string, turn: number): boolean => hash(`${turn} ${pair}`) % 2 === 1;
