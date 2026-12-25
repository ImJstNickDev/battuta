/** Days, weeks and seasons as text: `2026-12-25`, `2026-W52`, `2026-4`. No time zones inside. */
import type { Season } from "./types";

/** The local day of a time. */
export function dayOf(at: number): string {
  throw new Error(`not written yet: ${at}`);
}

/** Days from one to the other. */
export function daysBetween(from: string, to: string): number {
  throw new Error(`not written yet: ${from} ${to}`);
}

export function addDays(day: string, days: number): string {
  throw new Error(`not written yet: ${day} ${days}`);
}

/** ISO week: it begins on Monday. */
export function weekOf(day: string): string {
  throw new Error(`not written yet: ${day}`);
}

export function seasonOf(day: string): Season {
  throw new Error(`not written yet: ${day}`);
}
