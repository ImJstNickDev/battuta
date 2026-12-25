/** What an official test has changed. */
import { placeOf, speedOf } from "../../game/ranks";
import type { RankState } from "../../game/types";
import { type Exam, LETTERS_IN_A_WORD } from "../../model";

/**
 * `counted`: one of the first three. `placed`: the third of them. `up`: another place. `passing`:
 * one of the three texts that open a rank. `over`: they were not enough. `near`: fast enough for
 * the next place, and one more like this gives it. `below`: too slow. `top`: nothing above.
 */
export type Verdict = "counted" | "placed" | "up" | "passing" | "over" | "near" | "below" | "top";

export function verdictOf(before: RankState, after: RankState, { speed }: Exam): Verdict {
  if (!after.standing) return "counted";
  if (!before.standing) return "placed";
  if (placeOf(after.standing) > placeOf(before.standing)) return "up";
  const { next } = before;
  if (!next) return "top";
  if (next.passage) return after.next?.tries.length ? "passing" : "over";
  return speed < speedOf(next.standing) * LETTERS_IN_A_WORD ? "below" : "near";
}
