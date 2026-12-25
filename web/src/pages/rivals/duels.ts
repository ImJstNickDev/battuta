/** What a challenge at a distance means for whoever is looking at it. */
import type { DuelRow } from "../../api/generated/DuelRow";
import type { Person } from "../../api/generated/Person";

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
