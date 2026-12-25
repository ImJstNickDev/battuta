/** What a challenge at a distance means for whoever is looking at it. */
import { getDuels } from "../../api/client";
import type { DuelRow } from "../../api/generated/DuelRow";
import type { Person } from "../../api/generated/Person";
import { m } from "../../paraglide/messages";
import { app } from "../../state/app.svelte";

export interface Seen {
  /** `answer`: it waits for you. `wait`: it waits for the other. */
  readonly state: "answer" | "wait" | "won" | "lost" | "even";
  /** Nobody yet, when it is a link that nobody has opened. */
  readonly other: Person | null;
  /** Letters a minute, once both have typed. */
  readonly mine: number;
  readonly theirs: number;
}

export function seenBy({ mine, from, to, speeds }: DuelRow): Seen {
  const other = mine ? to : from;
  if (!speeds) return { state: mine ? "wait" : "answer", other, mine: 0, theirs: 0 };
  const [own, their] = mine ? speeds : [speeds[1], speeds[0]];
  const state = own === their ? "even" : own > their ? "won" : "lost";
  return { state, other, mine: own, theirs: their };
}

/** Who won, in a few words. */
export function endOf({ state, other }: Seen): string {
  const name = other?.name ?? "";
  if (state === "won") return m.rivals_row_won({ name });
  return state === "lost" ? m.rivals_row_lost({ name }) : m.rivals_row_even({ name });
}

/** All of them. The header hears how many wait now: one may have come since the page was opened. */
export async function readDuels(): Promise<readonly DuelRow[]> {
  const rows = await getDuels();
  waiting(rows.filter((row) => seenBy(row).state === "answer").length);
  return rows;
}

export function waiting(duels: number): void {
  const { info } = app;
  if (info?.me) app.info = { ...info, me: { ...info.me, duels } };
}

/** How far a ghost is after some milliseconds, as letters. `ghost` has the time of each letter. */
export function reachedAt(ghost: readonly number[], time: number): number {
  let [low, high] = [0, ghost.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((ghost[middle] ?? 0) <= time) low = middle + 1;
    else high = middle;
  }
  return low;
}
