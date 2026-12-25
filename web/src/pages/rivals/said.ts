/** Numbers and days as the pages of the challenges say them. */
import { ApiError } from "../../api/client";
import type { Person } from "../../api/generated/Person";
import { app } from "../../state/app.svelte";
import { LETTERS_IN_A_WORD } from "../../model";
import { m } from "../../paraglide/messages";
import { getLocale } from "../../paraglide/runtime";

/** Lanes of a live race, as the server knows them. */
export const MOST = 8;

export const inLetters = () => app.settings.unit === "letters";

/** Letters a minute, as the number that this person reads. */
export const rounded = (speed: number): number =>
  Math.round(inLetters() ? speed : speed / LETTERS_IN_A_WORD);

export function told(speed: number): string {
  const count = rounded(speed);
  return inLetters() ? m.rivals_letters({ count }) : m.rivals_words({ count });
}

/** This person, as the others see them. */
export function myself(): Person {
  const { ball, colours, title, plate } = app.settings;
  return { name: app.info?.me?.name ?? "", ball, colours, title, plate };
}

const long = new Intl.DateTimeFormat(getLocale(), {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const short = new Intl.DateTimeFormat(getLocale(), { day: "numeric", month: "long" });

/** A day such as `2026-12-28`. */
export const dayName = (day: string): string => long.format(new Date(day));
/** In one piece, at the end of a line. */
export const dateOf = (at: number): string => short.format(at).replaceAll(" ", "\u00a0");

/** What went wrong with a request, and what to do. */
export function problem(error: unknown): string {
  const code = error instanceof ApiError ? error.code : undefined;
  if (!code) console.error(error);
  if (code === "inconsistent" || code === "bad_request") return m.rivals_no_text();
  if (code === "full") return m.rivals_too_many_open();
  return code === "too_many_requests" ? m.rivals_too_many() : m.rivals_failed();
}
