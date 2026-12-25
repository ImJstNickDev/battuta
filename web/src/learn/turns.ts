/**
 * Whether exercises on slow pairs help can only be measured against pairs that get none. So half of
 * them stay without, two weeks at a time, then the halves change places. Which half follows from the
 * pair and from the day alone: every computer finds the same one, and nothing has to be kept.
 */
import params from "../../../shared/params.json" with { type: "json" };
import { addDays } from "../game/calendar";
import { hash } from "./random";

const DAY = 86_400_000;
/** 5 January 1970, a Monday: turns begin with a week. */
const FIRST = 4;

const { days } = params.compare;

/** The number of the turn that a day such as `2026-12-25` is in. */
export const turnOf = (day: string): number => Math.floor((Date.parse(day) / DAY - FIRST) / days);

/** The first day of a turn. */
export const beginningOf = (turn: number): string =>
  new Date((turn * days + FIRST) * DAY).toISOString().slice(0, 10);

/** The last one. */
export const lastDayOf = (turn: number): string => addDays(beginningOf(turn + 1), -1);

/**
 * Whether a pair gets no exercises in a turn. Another `draw` is another way to divide the pairs:
 * what somebody would see if the halves were others.
 */
export const isLeft = (pair: string, turn: number, draw = 0): boolean =>
  ((hash(draw > 0 ? `${pair} ${draw}` : pair) + turn) & 1) === 1;
