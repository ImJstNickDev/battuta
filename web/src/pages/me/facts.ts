/** The numbers of these pages: what `metrics` says about the runs in question. Pure. */
import params from "../../../../shared/params.json" with { type: "json" };
import { mondayOf, addDays } from "../../game/calendar";
import { type Advice, adviceOf } from "../../metrics/advice";
import {
  comparableOf,
  type Progress,
  progressOf,
  type Typical,
  typicalOf,
  unseenOf,
} from "../../metrics/progress";
import { CAUSES, type Cause, middleOf, type Numbers, type Sort } from "../../metrics/run";
import { type Hand, slowPairs, type Times, timesOf } from "../../metrics/times";
import {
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
import { type Run, speedOf } from "../../model";
import type { Kind } from "./kinds";
import { minutesOf } from "./practice";

/** A week of practice, from its Monday. Speeds are letters a minute. */
export interface Week {
  readonly day: string;
  /** Nothing when there were too few runs to say it. */
  readonly speed?: number;
  readonly minutes: number;
}

export interface Speeds {
  /** All the letters were in those texts. Before that, every new key slows everybody down. */
  readonly whole: boolean;
  readonly usual?: Typical;
  /** Runs still to come before there is a usual speed. */
  readonly needed: number;
  /** The runs that the usual speed rests on, the last one at the end. */
  readonly latest: readonly number[];
  /** Up to today, the empty ones too. */
  readonly weeks: readonly Week[];
  readonly progress: Progress;
  /** The most frequent first. */
  readonly kinds: readonly { readonly kind: Kind; readonly typical: Typical }[];
}

export function speedsOf(
  runs: readonly Run[],
  sortOf: (run: Run) => Sort,
  kindOf: (run: Run) => Kind,
  today: string,
): Speeds {
  const [last] = runs.slice(-1);
  const text = last ? comparableOf(runs, last, sortOf) : [];
  const whole = typicalOf(text) !== undefined;
  const others = unseenOf(runs).filter(
    (run) => sortOf(run) !== "paced" && run.score.typed >= params.speed.shortest,
  );
  const compared = whole ? text : others;
  const usual = typicalOf(compared);
  return {
    whole,
    ...(usual && { usual }),
    needed: Math.max(0, params.progress.typicalFrom - compared.length),
    latest: compared.slice(-params.speed.window).map(({ score }) => speedOf(score)),
    weeks: weeksOf(runs, compared, today),
    progress: progressOf(text, today),
    kinds: [...Map.groupBy(others, kindOf)].flatMap(([kind, some]) => {
      const typical = typicalOf(some);
      return typical ? [{ kind, typical }] : [];
    }),
  };
}

function weeksOf(runs: readonly Run[], compared: readonly Run[], today: string): Week[] {
  const all = Map.groupBy(runs, ({ day }) => mondayOf(day));
  const some = Map.groupBy(compared, ({ day }) => mondayOf(day));
  const weeks: Week[] = [];
  const first = compared[0] ?? runs[0];
  if (!first) return weeks;
  for (let day = mondayOf(first.day); day <= today; day = addDays(day, 7)) {
    const speeds = some.get(day)?.map(({ score }) => speedOf(score)) ?? [];
    weeks.push({
      day,
      ...(speeds.length >= params.progress.typicalFrom && { speed: middleOf(speeds) }),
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
  readonly advice?: Advice;
}

/** From the key logs of the latest runs. */
export function keysOf(numbers: readonly Numbers[], hand: Hand): Keys {
  const [lost, rhythm, advice] = [lostTime(numbers), rhythmOf(numbers), adviceOf(numbers, hand)];
  const times = timesOf(numbers, hand);
  return {
    runs: numbers.length,
    letters: numbers.reduce((sum, { typed }) => sum + typed, 0),
    times,
    slow: slowPairs(times),
    mistakes: mistakesOf(numbers, hand),
    specials: specialsOf(numbers, hand),
    byFinger: slipsByFinger(numbers, hand),
    byLetter: slipsByLetter(numbers),
    ...(lost && { minute: minuteOf(lost) }),
    ...(rhythm && { rhythm }),
    ...(advice && { advice }),
  };
}
