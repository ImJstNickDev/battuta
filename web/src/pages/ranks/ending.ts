/** What the page says when a test is over. */
import params from "../../../../shared/params.json";
import { nameOf, speedOf } from "../../game/ranks";
import type { RankState } from "../../game/types";
import { accuracyOf, type Exam, LETTERS_IN_A_WORD, type Score, type Settings } from "../../model";
import { m } from "../../paraglide/messages";
import { getLocale } from "../../paraglide/runtime";
import type { Judgement } from "../../state/tests.svelte";
import { figure, hourOf, inWords } from "./speeds";
import { verdictOf } from "./verdict";

const { accuracy: precise, letters, needed, placement, window } = params.exam;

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
  /** It did not count: the space bar begins another one. */
  readonly again: boolean;
}

const lost = (title: string, lead: string): Ending => ({
  title,
  lead,
  won: false,
  arrived: false,
  again: true,
});
const ended = (title: string, lead: string, won: boolean, arrived = false): Ending => ({
  title,
  lead,
  won,
  arrived,
  again: false,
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
  if (judgement === "refused") return lost(m.ranks_refused(), m.ranks_refused_more());
  if (judgement === "away")
    return ended(m.ranks_kept(), m.ranks_kept_more({ time: hourOf(until) }), false);

  const speed = inWords(judgement.speed, unit);
  const { standing } = after;
  const verdict = verdictOf(before, after, judgement);
  if (verdict === "counted") return ended(speed, m.ranks_counted({ done: valid.length }), true);
  if (standing && verdict === "placed") {
    // From the slowest: the one in the middle is in the middle of the sentence too.
    const speeds = valid
      .slice(0, placement)
      .map((one) => one.speed)
      .toSorted((a, b) => a - b)
      .map((one, index) =>
        index < placement - 1 ? String(figure(one, unit)) : inWords(one, unit),
      );
    const list = new Intl.ListFormat(getLocale()).format(speeds);
    return ended(`${nameOf(standing)}!`, m.ranks_placed({ speeds: list }), true, true);
  }
  if (standing && verdict === "up")
    return ended(`${nameOf(standing)}!`, m.ranks_up({ speed }), true, true);

  const goal = before.next;
  if (!goal || !standing) return ended(speed, m.ranks_top(), true);
  const rank = nameOf(goal.standing);
  const asked = inWords(speedOf(goal.standing) * LETTERS_IN_A_WORD, unit);
  if (verdict === "near") return ended(speed, m.ranks_near({ rank }), true);
  if (verdict === "over")
    return ended(speed, m.ranks_over({ rank, needed, window, speed: asked }), false);
  if (verdict === "passing") {
    const tries = after.next?.tries ?? [];
    const missing = Math.max(0, needed - tries.filter(Boolean).length);
    const left = window - tries.length;
    const lead = () => {
      if (missing > left) return m.ranks_passing_over({ rank, needed, speed: asked });
      if (missing === 1 && left === 1) return m.ranks_passing_last({ rank, speed: asked });
      return m.ranks_passing({ rank, missing, left, speed: asked });
    };
    return ended(speed, lead(), tries.at(-1) === true);
  }
  return ended(
    speed,
    m.ranks_below({ rank, speed: asked, standing: standing ? nameOf(standing) : "" }),
    false,
  );
}
