import { addDays, daysBetween } from "../../game/calendar";
import { earnedOf } from "../../game/points";
import type { Run } from "../../model";

export interface Pace {
  readonly unit: "stops" | "days" | "weeks" | "months";
  readonly count: number;
}

/** Who has typed for longer is judged by these last days: habits change. */
const LATELY = 28;
/** More stops than these are easier to imagine as days. */
const STOPS = 5;

/** How long some points take, for somebody who goes on as in the last weeks. */
export function paceTo(points: number, runs: readonly Run[], today: string): Pace | undefined {
  const since = addDays(today, 1 - LATELY);
  const lately = runs.filter(({ day, score }) => day >= since && score.right > 0);
  const [first] = lately;
  if (!first) return undefined;

  const each = lately.map(({ score }) => score.right).toSorted((a, b) => a - b);
  const stops = Math.ceil(points / (each[each.length >> 1] ?? 1));
  if (stops <= STOPS) return { unit: "stops", count: stops };

  const days = points / (earnedOf(lately) / (daysBetween(first.day, today) + 1));
  if (days <= 13) return { unit: "days", count: Math.ceil(days) };
  if (days <= 56) return { unit: "weeks", count: Math.round(days / 7) };
  return { unit: "months", count: Math.round(days / 30) };
}
