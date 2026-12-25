/** The numbers of these pages: what `metrics` says about the runs in question. Pure. */
import params from "../../../../shared/params.json" with { type: "json" };
import { mondayOf, addDays } from "../../game/calendar";
import { type Advice, adviceOf } from "../../metrics/advice";
import {
  comparableOf,
  type Progress,
  progressOf,
  spreadOf,
  type Typical,
  typicalOf,
  unseenOf,
} from "../../metrics/progress";
import { CAUSES, type Cause, middleOf, type Numbers, type Sort } from "../../metrics/run";
import { keysMet, type KeyTime } from "../../metrics/keys";
import {
  type Hand,
  isSlowWord,
  slowPairs,
  type Times,
  timesOf,
  type WordTime,
} from "../../metrics/times";
import {
  type Along,
  alongOf,
  type Cost,
  costOf,
  type KeyNumbers,
  lostTime,
  type Mistakes,
  mistakesOf,
  type Rhythm,
  rhythmOf,
  slipsByFinger,
  slipsByLetter,
  type Special,
  specialsOf,
} from "../../metrics/totals";
import { isLook, looksOf } from "../../learn/look";
import { type Run, speedOf } from "../../model";
import type { Kind } from "./kinds";
import { verdictOf } from "../start/placing";
import { minutesOf } from "./practice";

/** A week of practice, from its Monday, or from the first day of all. Speeds are letters a minute. */
export interface Week {
  readonly day: string;
  /** Nothing when there were too few runs to say it. `low` and `high` hold eight out of ten. */
  readonly speed?: number;
  readonly low?: number;
  readonly high?: number;
  readonly minutes: number;
}

export interface Speeds {
  /** All the letters were in those texts. Before that, every new key slows everybody down. */
  readonly whole: boolean;
  readonly usual?: Typical;
  /** Runs still to come before there is a usual speed. */
  readonly needed: number;
  /** The runs that the usual speed rests on, the last one at the end. */
  readonly latest: readonly Run[];
  /** Up to today, the empty ones too. */
  readonly weeks: readonly Week[];
  readonly progress: Progress;
  /** The most frequent first. */
  readonly kinds: readonly { readonly kind: Kind; readonly typical: Typical }[];
}

export function speedsOf(
  runs: readonly Run[],
  /** On every keyboard, and since the first day: a text that one of them has is not new. */
  all: readonly Run[],
  sortOf: (run: Run) => Sort,
  kindOf: (run: Run) => Kind,
  today: string,
): Speeds {
  const [last] = runs.slice(-1);
  const chosen = new Set(runs);
  const fresh = unseenOf(all).filter((run) => chosen.has(run));
  const text = last ? comparableOf(fresh, last, sortOf) : [];
  const whole = typicalOf(text) !== undefined;
  const others = fresh.filter(
    (run) =>
      sortOf(run) !== "paced" &&
      // The first test says how somebody typed before, not how they do.
      !isLook(run.place) &&
      run.score.typed >= params.speed.shortest,
  );
  const compared = whole ? text : others;
  const usual = typicalOf(compared);
  return {
    whole,
    ...(usual && { usual }),
    needed: Math.max(0, params.progress.typicalFrom - compared.length),
    latest: compared.slice(-params.speed.window),
    weeks: weeksOf(runs, compared, today),
    progress: progressOf(text, today),
    kinds: [...Map.groupBy(others, kindOf)].flatMap(([kind, some]) => {
      const typical = typicalOf(some);
      return typical ? [{ kind, typical }] : [];
    }),
  };
}

/**
 * How fast somebody typed while they looked at the keys: where the new way has to arrive. Nothing
 * for whoever did not say it, or did not look.
 */
export function oldWayOf(runs: readonly Run[], language: string): number | undefined {
  // Once the exercises have begun, a line says how somebody types now.
  const begun = runs.findIndex(({ place }) => !isLook(place));
  const first = looksOf(begun < 0 ? runs : runs.slice(0, begun), language).at(-1);
  if (!first || verdictOf(first.usual.score, first.covered?.score) !== "eyes") return undefined;
  return speedOf(first.usual.score);
}

/**
 * The usual speed of some runs, with the wrong keys too: nothing when too few have their log. What
 * has one can be slower than the rest, so only its share of wrong keys counts, not its speed.
 */
export function rawOf(
  runs: readonly Run[],
  numbers: readonly Numbers[],
  usual: number,
): number | undefined {
  const known = new Map(numbers.map((one) => [one.id, one]));
  const presses = runs.flatMap(({ id, score }) => {
    const { pressed } = known.get(id) ?? {};
    return pressed && score.kept > 0 ? [pressed / score.kept] : [];
  });
  return presses.length < params.progress.typicalFrom ? undefined : usual * middleOf(presses);
}

function weeksOf(runs: readonly Run[], compared: readonly Run[], today: string): Week[] {
  const all = Map.groupBy(runs, ({ day }) => mondayOf(day));
  const some = Map.groupBy(compared, ({ day }) => mondayOf(day));
  const weeks: Week[] = [];
  const first = compared[0] ?? runs[0];
  if (!first) return weeks;
  for (let day = mondayOf(first.day); day <= today; day = addDays(day, 7)) {
    const own = some.get(day) ?? [];
    const { speed, low, high } = spreadOf(own);
    weeks.push({
      day: day < first.day ? first.day : day,
      ...(own.length >= params.progress.typicalFrom && { speed, low, high }),
      minutes: minutesOf(all.get(day) ?? []),
    });
  }
  // This week is not over: nobody has written too little yet.
  return weeks.at(-1)?.speed === undefined ? weeks.slice(0, -1) : weeks;
}

/** A minute in whole seconds, that add up to sixty. */
export interface Minute {
  /** At the usual pace. */
  readonly typing: number;
  /** The most expensive first. */
  readonly parts: readonly { readonly cause: Cause; readonly seconds: number }[];
}

function minuteOf(lost: Readonly<Record<Cause, number>>): Minute {
  const parts = CAUSES.map((cause) => ({ cause, seconds: Math.round(lost[cause]) }))
    .filter(({ seconds }) => seconds > 0)
    .toSorted((one, two) => two.seconds - one.seconds);
  return { typing: 60 - parts.reduce((sum, { seconds }) => sum + seconds, 0), parts };
}

export interface Keys {
  /** Runs, and letters, that all of this rests on. */
  readonly runs: number;
  readonly letters: number;
  readonly minute?: Minute;
  readonly times: Times;
  /** The slowest first, only the ones that surely are. */
  readonly slow: readonly string[];
  readonly mistakes: Mistakes;
  readonly specials: Partial<Record<Special, KeyNumbers>>;
  readonly byFinger: ReadonlyMap<number, KeyNumbers>;
  readonly byLetter: ReadonlyMap<string, KeyNumbers>;
  readonly rhythm?: Rhythm;
  /** Every key of the keyboard that was met. */
  readonly met: readonly KeyTime[];
  readonly cost?: Cost;
  readonly advice?: Advice;
}

/** From the key logs of the latest runs. `isTrained`: the pairs that may have exercises now. */
export function keysOf(
  numbers: readonly Numbers[],
  hand: Hand,
  isTrained?: (pair: string) => boolean,
): Keys {
  const [lost, rhythm] = [lostTime(numbers), rhythmOf(numbers)];
  const advice = adviceOf(numbers, hand, isTrained);
  const [times, cost] = [timesOf(numbers, hand), costOf(numbers)];
  return {
    runs: numbers.length,
    letters: numbers.reduce((sum, { typed }) => sum + typed, 0),
    times,
    slow: slowPairs(times),
    mistakes: mistakesOf(numbers, hand),
    specials: specialsOf(numbers, hand),
    byFinger: slipsByFinger(numbers, hand),
    byLetter: slipsByLetter(numbers),
    met: keysMet(numbers, hand, times),
    ...(cost && { cost }),
    ...(lost && { minute: minuteOf(lost) }),
    ...(rhythm && { rhythm }),
    ...(advice && { advice }),
  };
}

/** What only real language can say. */
export interface Texts {
  readonly runs: number;
  /** Words typed often enough to say something. */
  readonly known: number;
  /** Only the ones that surely are slow, the worst first. */
  readonly slow: readonly WordTime[];
  readonly along?: Along;
}

/** From the key logs of the latest texts: whoever is learning the marks types few of them. */
export function textsOf(numbers: readonly Numbers[], hand: Hand): Texts {
  const [{ words }, along] = [timesOf(numbers, hand), alongOf(numbers)];
  return {
    runs: numbers.length,
    known: words.length,
    slow: words.filter(isSlowWord),
    ...(along && { along }),
  };
}
