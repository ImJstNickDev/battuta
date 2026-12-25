/** What the page says when a test is over. */
import params from "../../../../shared/params.json";
import { nameOf, speedOf } from "../../game/ranks";
import type { RankState, Standing } from "../../game/types";
import {
  accuracyOf,
  type Exam,
  figureOf,
  LETTERS_IN_A_WORD,
  type Score,
  type Settings,
} from "../../model";
import { m } from "../../paraglide/messages";
import { getLocale } from "../../paraglide/runtime";
import type { Judgement } from "../../state/tests.svelte";
import { hourOf, inWords } from "./speeds";
import { verdictOf } from "./verdict";

const { accuracy: precise, letters, needed, placement } = params.exam;

/** How a test ended. */
export interface Result {
  readonly before: RankState;
  readonly after: RankState;
  /** The valid tests of the season, the last one too. */
  readonly valid: readonly Exam[];
  readonly score: Score;
  /** What the server says of it. */
  readonly judgement: Judgement;
  /** Unix time in milliseconds until when it can be handed in. */
  readonly until: number;
}

export interface Ending {
  readonly title: string;
  readonly lead: string;
  /** Something was won: the page is yellow, as at the end of a stop. */
  readonly won: boolean;
  /** Somebody stands where they never stood in this season. */
  readonly arrived: boolean;
  /** What the space bar does: the next test, another try, or back to the page of the ranks. */
  readonly next: "test" | "again" | "back";
}

const lost = (title: string, lead: string): Ending => ({
  title,
  lead,
  won: false,
  arrived: false,
  next: "again",
});
const ended = (title: string, lead: string, won: boolean): Ending => ({
  title,
  lead,
  won,
  arrived: false,
  next: "test",
});
const arrived = (standing: Standing, lead: string): Ending => ({
  title: `${nameOf(standing)}!`,
  lead,
  won: true,
  arrived: true,
  next: "back",
});

export function endingOf(result: Result, unit: Settings["unit"]): Ending {
  const { before, after, valid, score, judgement, until } = result;

  if (score.kept < letters)
    return lost(m.ranks_short(), m.ranks_short_more({ letters: score.kept, needed: letters }));
  const accuracy = typeof judgement === "string" ? accuracyOf(score) : judgement.accuracy;
  if (accuracy < precise)
    return lost(m.ranks_imprecise({ accuracy }), m.ranks_imprecise_more({ needed: precise }));
  if (judgement === "late")
    return lost(m.ranks_expired(), m.ranks_expired_more({ time: hourOf(until) }));
  if (judgement === "closed") return lost(m.ranks_refused(), m.ranks_closed_more());
  if (judgement === "refused") return lost(m.ranks_refused(), m.ranks_refused_more());
  if (judgement === "away")
    return {
      ...ended(m.ranks_kept(), m.ranks_kept_more({ time: hourOf(until) }), false),
      next: "back",
    };

  const speed = inWords(judgement.speed, unit);
  const { standing } = after;
  const verdict = verdictOf(before, after, judgement);
  if (verdict === "counted") return ended(speed, m.ranks_counted({ left: after.placement }), true);
  if (standing && verdict === "placed") {
    // From the slowest: the one in the middle is in the middle of the sentence too.
    const speeds = valid
      .slice(0, placement)
      .map((one) => one.speed)
      .toSorted((a, b) => a - b)
      .map((one, index) =>
        index < placement - 1 ? String(figureOf(one, unit)) : inWords(one, unit),
      );
    const list = new Intl.ListFormat(getLocale()).format(speeds);
    return arrived(standing, m.ranks_placed({ speeds: list }));
  }
  if (standing && verdict === "up") return arrived(standing, m.ranks_up({ speed }));

  const goal = before.next;
  if (!goal) return ended(speed, m.ranks_top(), true);
  const rank = nameOf(goal.standing);
  const asked = inWords(speedOf(goal.standing) * LETTERS_IN_A_WORD, unit);
  if (verdict === "near")
    return ended(speed, m.ranks_passing({ rank, missing: 1, speed: asked }), true);
  if (verdict === "over") return ended(speed, m.ranks_over({ rank }), false);
  if (verdict === "passing") {
    const tries = after.next?.tries ?? [];
    const missing = needed - tries.filter(Boolean).length;
    return ended(speed, m.ranks_passing({ rank, missing, speed: asked }), tries.at(-1) === true);
  }
  return ended(speed, m.ranks_below({ rank, speed: asked }), false);
}
