import { getLocale } from "../../paraglide/runtime";

const DAY = 86_400_000;

const midnight = (at: number): number => new Date(at).setHours(0, 0, 0, 0);

/** "today", "yesterday", "3 days ago"; after a week, the date. For the middle of a sentence. */
export function daysAgo(at: number, now: number, locale: string = getLocale()): string {
  // Rounded: the day when the clocks change has an hour more, or less.
  const days = Math.round((midnight(now) - midnight(at)) / DAY);
  if (days < 7)
    return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(
      -Math.max(0, days),
      "day",
    );
  return new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(at);
}
