/** Days, weeks and seasons as text: `2026-12-25`, `2026-W52`, `2026-4`. No time zones inside. */
import type { Season } from "./types";

const DAY = 86_400_000;

const two = (number: number) => String(number).padStart(2, "0");

/** The local day of a time. */
export function dayOf(at: number): string {
  const date = new Date(at);
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Days from one to the other. */
export const daysBetween = (from: string, to: string): number =>
  (Date.parse(to) - Date.parse(from)) / DAY;

export const addDays = (day: string, days: number): string =>
  new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10);

/** The first day of its week. */
export const mondayOf = (day: string): string =>
  addDays(day, -((new Date(day).getUTCDay() + 6) % 7));

/** ISO week: it begins on Monday, and belongs to the year of its Thursday. */
export function weekOf(day: string): string {
  const thursday = addDays(mondayOf(day), 3);
  const year = thursday.slice(0, 4);
  return `${year}-W${two(Math.floor(daysBetween(`${year}-01-01`, thursday) / 7) + 1)}`;
}

export function seasonOf(day: string): Season {
  const year = day.slice(0, 4);
  const quarter = Math.ceil(Number(day.slice(5, 7)) / 3);
  const last = 3 * quarter;
  return {
    id: `${year}-${quarter}`,
    from: `${year}-${two(last - 2)}-01`,
    to: `${year}-${two(last)}-${last === 6 || last === 9 ? 30 : 31}`,
  };
}
