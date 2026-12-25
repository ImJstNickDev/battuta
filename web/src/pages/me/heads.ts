/** What every subject says first: its title is its answer. */
import params from "../../../../shared/params.json" with { type: "json" };
import { typedAsUsual } from "../../learn/look";
import type { Layout } from "../../learn/types";
import { type Special, SPECIALS } from "../../metrics/totals";
import type { Run } from "../../model";
import { m } from "../../paraglide/messages";
import { boardOf, slowestKeys } from "./board";
import type { Keys, Speeds, Texts } from "./facts";
import { fingerName, slowestOf } from "./fingers";
import type { Kind } from "./kinds";
import type { Known } from "./language";
import { daysOf, minutesOf } from "./practice";
import { count, keyName, list, minutes, rangeOf, speedWords } from "./say";

/** Those that the first page says in a word, below the four that it draws. */
export const OTHERS = [
  "keys",
  "fingers",
  "pairs",
  "words",
  "signs",
  "rhythm",
  "language",
  "runs",
] as const;
export const SUBJECTS = ["speed", "mistakes", "minute", "practice", ...OTHERS] as const;
export type Subject = (typeof SUBJECTS)[number];

export interface Head {
  /** Without one the page has the name of the subject. */
  readonly title?: string;
  readonly lead?: string;
  /** There is nothing to draw yet: the lead says what is missing. */
  readonly early?: boolean;
}

/** What there is to tell. Nothing yet: it is still being read. */
export interface About {
  readonly runs: readonly Run[];
  readonly speeds?: Speeds | undefined;
  readonly keys?: Keys | undefined;
  readonly texts?: Texts | undefined;
  readonly layout?: Layout | undefined;
  readonly known?: Known | undefined;
  /** Of the texts that somebody has chosen, if they have. */
  readonly kind?: Kind | "";
}

export const NAMES: Readonly<Record<Subject, () => string>> = {
  speed: m.me_speed,
  mistakes: m.me_mistakes,
  minute: m.me_minute,
  practice: m.me_practice,
  keys: m.me_keys,
  pairs: m.me_pairs,
  words: m.me_words,
  fingers: m.me_fingers,
  signs: m.me_signs,
  rhythm: m.me_rhythm,
  language: m.me_language,
  runs: m.me_runs,
};

const early = (lead: string): Head => ({ lead, early: true });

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
export function strikesOf(runs: readonly Run[]) {
  const scores = typedAsUsual(runs).map(({ score }) => score);
  return {
    typed: scores.reduce((sum, { typed }) => sum + typed, 0),
    right: scores.reduce((sum, { right }) => sum + right, 0),
  };
}

/** One wrong letter out of how many: nothing when all of them were right. */
export function oneIn(runs: readonly Run[]): number {
  const { typed, right } = strikesOf(runs);
  return typed > right ? Math.round(typed / (typed - right)) : 0;
}

/** The thumbs have only the space bar. */
const TYPING = 8;

const HEADS: Readonly<Record<Subject, (about: About) => Head>> = {
  speed({ speeds }) {
    if (!speeds?.usual) return early(m.me_speed_early({ count: speeds?.needed ?? 1 }));
    const { speed, low, high } = speeds.usual;
    return {
      title: speedWords(speed),
      lead: m.me_speed_lead(rangeOf(low, high)),
    };
  },
  mistakes({ runs }) {
    const { typed, right } = strikesOf(runs);
    if (typed === 0) return early(m.me_nothing());
    const letters = oneIn(runs);
    return {
      title: letters > 0 ? m.me_one_in({ count: letters }) : m.me_no_mistakes(),
      lead: `${m.me_mistakes_lead({ right: count(right), typed: count(typed) })} ${m.me_mistakes_fixed()}`,
    };
  },
  minute({ keys }) {
    if (!keys?.minute) return early(m.me_early());
    return { title: m.me_minute_title({ count: keys.minute.typing }) };
  },
  practice({ runs }) {
    if (runs.length === 0) return early(m.me_nothing());
    return {
      title: m.me_practice_title({ time: minutes(minutesOf(runs)) }),
      lead: m.me_practice_more({ count: daysOf(runs) }),
    };
  },
  pairs({ keys }) {
    if (!keys || keys.times.pairs.length === 0) return early(m.me_pairs_nothing());
    const worst = keys.slow.slice(0, 3);
    return {
      title: worst.length > 0 ? m.me_pairs_title({ pairs: list(worst) }) : m.me_pairs_even(),
    };
  },
  words({ texts }) {
    if (!texts || texts.known === 0) return early(m.me_words_early());
    const worst = texts.slow.slice(0, 3).map(({ word }) => word);
    if (worst.length === 0) return { title: m.me_words_even() };
    return {
      title: m.me_words_title({ count: worst.length, words: list(worst) }),
      lead: m.me_words_lead(),
    };
  },
  keys({ keys, layout }) {
    if (!layout || !keys?.met.some(({ time }) => time)) return early(m.me_fingers_early());
    const worst = slowestKeys(boardOf(layout, keys.met)).slice(0, 3);
    return {
      title:
        worst.length > 0
          ? m.me_keys_title({
              count: worst.length,
              keys: list(worst.map(({ name }) => keyName(name))),
            })
          : m.me_keys_even(),
      lead: m.me_keys_lead(),
    };
  },
  fingers({ keys }) {
    const fingers = keys?.times.fingers ?? [];
    if (fingers.length < 2) return early(m.me_fingers_early());
    const slow = slowestOf(fingers);
    return {
      title: slow
        ? m.me_fingers_title({ finger: fingerName(slow.finger).toLowerCase() })
        : fingers.length < TYPING
          ? m.me_fingers_even_of({ count: fingers.length })
          : m.me_fingers_even(),
      lead: m.me_fingers_lead(),
    };
  },
  signs({ keys }) {
    const timesOf = (kind: Special) => keys?.specials[kind]?.times ?? 0;
    const [dear] = SPECIALS.map((kind) => ({ kind, times: timesOf(kind) })).toSorted(
      (one, two) => two.times - one.times,
    );
    if (dear && dear.times > SAME)
      return { title: DEAR[dear.kind]({ times: count(dear.times, 1) }) };
    // This title names both. The first weeks have only what is on the home row: an accent, or a mark.
    return timesOf("shift") > 0 && timesOf("marks") > 0
      ? { title: m.me_signs_even() }
      : early(m.me_signs_early());
  },
  rhythm({ keys }) {
    if (!keys?.rhythm) return early(m.me_rhythm_early());
    return {
      title: m.me_rhythm_title({ times: count(keys.rhythm.spread, 1) }),
      lead: m.me_rhythm_lead(),
    };
  },
  language({ known }) {
    if (!known) return early(m.app_wait());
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
    return { title: m.me_runs_count({ count: runs.length, runs: count(runs.length) }) };
  },
};

/** What needs the keys of the latest runs, not only their results. */
export const FROM_KEYS: ReadonlySet<Subject> = new Set([
  "mistakes",
  "minute",
  "keys",
  "fingers",
  "pairs",
  "signs",
  "rhythm",
]);

/** Whether what a subject needs has been read. */
export const readyFor = (
  subject: Subject,
  { speeds, keys, texts, layout, known }: Omit<About, "runs">,
): boolean =>
  FROM_KEYS.has(subject)
    ? !!keys && !!layout
    : subject === "words"
      ? !!texts
      : subject === "speed"
        ? !!speeds
        : subject !== "language" || !!known;

/** The others are about times, and in a game the game sets the pace: more of them say no more. */
const WITHOUT_TIMES: ReadonlySet<Subject> = new Set(["mistakes", "practice", "language", "runs"]);

export function headOf(subject: Subject, about: About): Head {
  const head = HEADS[subject](about);
  return head.early && about.kind === "games" && !WITHOUT_TIMES.has(subject)
    ? early(m.me_games_early())
    : head;
}
