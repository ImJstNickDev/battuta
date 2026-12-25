/** Days, times and names, as people say them. */
import { region } from "../../app/region";
import { m } from "../../paraglide/messages";
import { getLocale } from "../../paraglide/runtime";

const DAY = 24 * 60 * 60 * 1000;

const locale = getLocale();
const near = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
const thisYear = new Intl.DateTimeFormat(region, { day: "numeric", month: "long" });
const anyYear = new Intl.DateTimeFormat(region, { dateStyle: "long" });
const clock = new Intl.DateTimeFormat(region, { timeStyle: "short" });
const list = new Intl.ListFormat(locale);
const sizes = [
  ["megabyte", 1e6],
  ["kilobyte", 1e3],
] as const;

const startOf = (at: Date): number => new Date(at).setHours(0, 0, 0, 0);

/** "12 December", or "12 December 2025" in another year. */
export const dateOf = (at: number | Date, now: Date): string =>
  (new Date(at).getFullYear() === now.getFullYear() ? thisYear : anyYear).format(at);

/** "today", "yesterday", then the date. */
export function dayOf(at: number | Date, now: Date): string {
  const day = new Date(at);
  // Two days a year have an hour more or less.
  const days = Math.round((startOf(day) - startOf(now)) / DAY);
  if (days === 0 || days === -1) return near.format(days, "day");
  return dateOf(day, now);
}

/** A day without its hour, such as `2026-12-25`: it is the same day wherever it is read. */
export function dayNamed(day: string, now: Date): string {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  return dayOf(new Date(year, month - 1, date), now);
}

export const timeOf = (at: number): string => clock.format(at);

/** "today, 04:00". */
export const momentOf = (at: number, now: Date): string => `${dayOf(at, now)}, ${timeOf(at)}`;

export const capital = (text: string): string =>
  text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);

/** The first ones of many names, and how many are left. */
export function namesOf(names: readonly string[], most = 12): string {
  if (names.length <= most + 1) return list.format(names);
  const count = names.length - most;
  return m.admin_names_more({ names: names.slice(0, most).join(", "), count });
}

export function sizeOf(bytes: number): string {
  const [unit, size] = sizes.find(([, least]) => bytes >= least) ?? sizes[1];
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit,
    maximumFractionDigits: size === 1e6 ? 1 : 0,
  }).format(bytes / size);
}
