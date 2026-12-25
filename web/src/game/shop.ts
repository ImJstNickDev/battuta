/** What can be bought with points, and what can only be won. */
import type { Item, Level, RankState, Streak } from "./types";

export const ITEMS: readonly Item[] = [];

/** What is on sale today: the looks of a season come back every year. */
export function onSale(today: string): readonly Item[] {
  throw new Error(`not written yet: ${today}`);
}

/** The things won so far. Once won, they stay. */
export function winsOf(level: Level, streak: Streak, ranks: readonly RankState[]): Set<string> {
  throw new Error(`not written yet: ${level.number} ${streak.days} ${ranks.length}`);
}
