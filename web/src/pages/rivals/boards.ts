/** What a leaderboard says about whoever is looking at it. */
import type { BoardRow } from "../../api/generated/BoardRow";
import { m } from "../../paraglide/messages";

/** "4th place of 12", or nothing for who is not there. `count` is everybody, also who is not in the
 * rows. */
export function placed(rows: readonly BoardRow[], count: number): string {
  const mine = rows.find(({ me }) => me);
  if (!mine) return "";
  if (count === 1) return m.rivals_place_alone();
  const { place } = mine;
  return place === 1 ? m.rivals_place_first({ count }) : m.rivals_place({ place, count });
}
