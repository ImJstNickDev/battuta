/** What every subject says first: its title is its answer. */
import params from "../../../../shared/params.json" with { type: "json" };
import { type Special, SPECIALS } from "../../metrics/totals";
import type { Run } from "../../model";
import { m } from "../../paraglide/messages";
import type { Keys, Speeds } from "./facts";
import { fingerName, slowestOf } from "./fingers";
import type { Known } from "./language";
import { daysOf, minutesOf } from "./practice";
import { count, inUnit, list, longDay, minutes, speedWords } from "./say";

export const SUBJECTS = [
  "speed",
  "mistakes",
  "minute",
  "practice",
  "pairs",
  "fingers",
  "signs",
  "rhythm",
  "language",
  "runs",
] as const;
export type Subject = (typeof SUBJECTS)[number];

export interface Head {
  readonly title: string;
  readonly lead: string;
  /** There is nothing to draw yet: the lead says what is missing. */
  readonly early?: boolean;
}

/** What there is to tell. Nothing yet: it is still being read. */
export interface About {
  readonly runs: readonly Run[];
  readonly speeds?: Speeds | undefined;
  readonly keys?: Keys | undefined;
  readonly known?: Known | undefined;
}

export const NAMES: Readonly<Record<Subject, () => string>> = {
  speed: m.me_speed,
  mistakes: m.me_mistakes,
  minute: m.me_minute,
  practice: m.me_practice,
  pairs: m.me_pairs,
  fingers: m.me_fingers,
  signs: m.me_signs,
  rhythm: m.me_rhythm,
  language: m.me_language,
  runs: m.me_runs,
};

const early = (lead: string): Head => ({ title: m.me_early(), lead, early: true });

/** Less than a tenth more than a letter: nobody would notice. */
export const SAME = params.metrics.pair.slower;

const DEAR: Readonly<Record<Special, (inputs: { times: string }) => string>> = {
  accents: m.me_signs_accents,
  shift: m.me_signs_shift,
  digits: m.me_signs_digits,
  marks: m.me_signs_marks,
  altGr: m.me_signs_alt_gr,
  dead: m.me_signs_dead,
};

/** Letters met, and letters right at the first strike. */
export const strikesOf = (runs: readonly Run[]) => ({
  typed: runs.reduce((sum, { score }) => sum + score.typed, 0),
  right: runs.reduce((sum, { score }) => sum + score.right, 0),
});

/** One wrong letter out of how many: nothing when all of them were right. */
export function oneIn(runs: readonly Run[]): number {
  const { typed, right } = strikesOf(runs);
  return typed > right ? Math.round(typed / (typed - right)) : 0;
}

const HEADS: Readonly<Record<Subject, (about: About) => Head>> = {
  speed({ speeds }) {
    if (!speeds?.usual) return early(m.me_speed_early({ count: speeds?.needed ?? 1 }));
    const { speed, low, high } = speeds.usual;
    return {
      title: speedWords(speed),
      lead: m.me_speed_lead({ low: inUnit(low), high: inUnit(high) }),
    };
  },
  mistakes({ runs }) {
    const { typed, right } = strikesOf(runs);
    if (typed === 0) return early(m.me_nothing());
    const letters = oneIn(runs);
    return {
      title: letters > 0 ? m.me_one_in({ count: letters }) : m.me_no_mistakes(),
      lead: m.me_mistakes_lead({ right: count(right), typed: count(typed) }),
    };
  },
  minute({ keys }) {
    if (!keys?.minute) return early(m.me_minute_early());
    const { typing } = keys.minute;
    return {
      title: m.me_minute_title({ count: typing }),
      lead: m.me_minute_lead({ rest: 60 - typing }),
    };
  },
  practice({ runs }) {
    const [first] = runs;
    if (!first) return early(m.me_nothing());
    return {
      title: m.me_practice_title({ time: minutes(minutesOf(runs)) }),
      lead: m.me_practice_lead({ count: daysOf(runs), day: longDay(first.day) }),
    };
  },
  pairs({ keys }) {
    if (!keys || keys.times.pairs.length === 0) return early(m.me_pairs_nothing());
    const worst = keys.slow.slice(0, 3);
    if (worst.length === 0) return { title: m.me_pairs_even(), lead: m.me_pairs_even_more() };
    return {
      title: m.me_pairs_title({ pairs: list(worst) }),
      lead: m.me_pairs_lead(),
    };
  },
  fingers({ keys }) {
    const fingers = keys?.times.fingers ?? [];
    if (fingers.length < 2) return early(m.me_fingers_early());
    const slow = slowestOf(fingers);
    return {
      title: slow
        ? m.me_fingers_title({ finger: fingerName(slow.finger).toLowerCase() })
        : m.me_fingers_even(),
      lead: m.me_fingers_lead(),
    };
  },
  signs({ keys }) {
    const [dear] = SPECIALS.map((kind) => ({ kind, times: keys?.specials[kind]?.times ?? 0 }))
      .filter(({ times }) => times > 0)
      .toSorted((one, two) => two.times - one.times);
    if (!dear) return early(m.me_signs_early());
    return {
      title:
        dear.times > SAME ? DEAR[dear.kind]({ times: count(dear.times, 1) }) : m.me_signs_even(),
      lead: m.me_signs_lead(),
    };
  },
  rhythm({ keys }) {
    if (!keys?.rhythm) return early(m.me_rhythm_early());
    return {
      title: m.me_rhythm_title({ times: count(keys.rhythm.spread, 1) }),
      lead: m.me_rhythm_lead(),
    };
  },
  language({ known }) {
    if (!known) return early(m.me_language_early());
    return {
      title: m.me_language_title({
        count: known.words,
        words: count(known.words),
        all: count(known.all),
      }),
      lead: m.me_language_lead(),
    };
  },
  runs({ runs }) {
    if (runs.length === 0) return early(m.me_nothing());
    return {
      title: m.me_runs_count({ count: runs.length, runs: count(runs.length) }),
      lead: m.me_runs_lead(),
    };
  },
};

/** What needs the keys of the latest runs, not only their results. */
export const FROM_KEYS: ReadonlySet<Subject> = new Set([
  "mistakes",
  "minute",
  "pairs",
  "fingers",
  "signs",
  "rhythm",
]);

/** Whether what a subject needs has been read. */
export const readyFor = (subject: Subject, { speeds, keys, known }: Omit<About, "runs">): boolean =>
  FROM_KEYS.has(subject)
    ? !!keys
    : subject === "speed"
      ? !!speeds
      : subject !== "language" || !!known;

export const headOf = (subject: Subject, about: About): Head => HEADS[subject](about);
