/** How this page writes numbers, days and lengths of time. */
import { vowelIn } from "../../app/numbers";
import { region } from "../../app/region";
import { daysBetween } from "../../game/calendar";
import { figureOf, LETTERS_IN_A_WORD } from "../../model";
import { m } from "../../paraglide/messages";
import { getLocale } from "../../paraglide/runtime";
import { app } from "../../state/app.svelte";

const locale = getLocale();
// A day has no time zone: it was the day of whoever typed.
const short = new Intl.DateTimeFormat(region, { day: "numeric", month: "short", timeZone: "UTC" });
const long = new Intl.DateTimeFormat(region, { day: "numeric", month: "long", timeZone: "UTC" });
const full = new Intl.DateTimeFormat(region, { dateStyle: "long", timeZone: "UTC" });
const clock = new Intl.DateTimeFormat(region, { timeStyle: "short" });
const all = new Intl.ListFormat(locale);

export const count = (value: number, digits = 0): string =>
  value.toLocaleString(locale, { maximumFractionDigits: digits });
/** "−12%". */
export const change = (share: number): string =>
  share.toLocaleString(locale, { style: "percent", signDisplay: "exceptZero" });
export const list = (words: readonly string[]): string => all.format(words);

/** A key, or what it types, inside a sentence: a mark alone would look like one of ours. */
export function keyName(typed: string): string {
  if (typed.trim() === "") return m.hands_space();
  return /^[\p{L}\p{N}]/u.test(typed) ? typed : `“${typed}”`;
}

/** From letters a minute to what the person has chosen to read. */
export const inUnit = (speed: number): number => figureOf(speed, app.settings.unit);

/** The two ends as they are written, without what comes after the comma: 8.1 to 8.9 is 8 to 9. */
export const rangeOf = (low: number, high: number) => ({
  low: inUnit(low),
  high: Math.max(inUnit(low) + 1, inUnit(high)),
});

/** Judged as it is written: 45 is between 43 and 45, whatever comes after the comma. */
export function isWithin(speed: number, low: number, high: number): boolean {
  const range = rangeOf(low, high);
  return inUnit(speed) >= range.low && inUnit(speed) <= range.high;
}

/** A round number not far above a speed that somebody has already had. */
export function nextStep(speed: number): { readonly speed: number } {
  const words = app.settings.unit === "words";
  const [round, near] = words ? [5, 2] : [25, 10];
  const goal = Math.ceil((inUnit(speed) + near) / round) * round;
  return { speed: words ? goal * LETTERS_IN_A_WORD : goal };
}

/** "31 words a minute". */
export function speedWords(speed: number): string {
  const value = inUnit(speed);
  const say = app.settings.unit === "words" ? m.me_words_a_minute : m.me_letters_a_minute;
  return say({ count: value, speed: count(value) });
}
/** The same words, without a number before them. */
export const unitName = (): string =>
  app.settings.unit === "words" ? m.me_words_unit() : m.me_letters_unit();

/** "4 hours and 10 minutes". */
export function minutes(value: number): string {
  const [hours, rest] = [Math.floor(Math.round(value) / 60), Math.round(value) % 60];
  const parts = [
    ...(hours > 0 ? [m.me_hours({ count: hours, hours: count(hours) })] : []),
    ...(rest > 0 || hours === 0 ? [m.me_minutes({ count: rest })] : []),
  ];
  return list(parts);
}

/** "12 Oct". */
export const dayName = (day: string): string => short.format(new Date(day));
export const longDay = (day: string): string => long.format(new Date(day));
/** The same, for a sentence that says "since" or "until" before it. */
export const dayAfter = (day: string) => ({ day: longDay(day), vowel: vowelIn(longDay(day)) });
const fullDay = (day: string): string => full.format(new Date(day));
export const timeOf = (at: number): string => clock.format(at);

const ago = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
/** "Today", "yesterday", or the day. */
export function agoDay(day: string): string {
  const days = daysBetween(day, app.today);
  if (days >= 0 && days < 2) return ago.format(-days, "day");
  return day.slice(0, 4) === app.today.slice(0, 4) ? longDay(day) : fullDay(day);
}

/** "1:04", on a line of time. */
export function clockOf(milliseconds: number): string {
  const whole = Math.floor(Math.max(0, milliseconds) / 1000);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
