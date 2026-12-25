/** Practice, usual speed, and whether somebody is faster than before. Read from the runs alone. */
import params from "../../../shared/params.json" with { type: "json" };
import { type Run, speedOf } from "../model";
import { middleOf, type Sort } from "./run";

const rules = params.progress;
const DAY = 86_400_000;

type SortOf = (run: Run) => Sort;

export interface Day {
  readonly day: string;
  /** Milliseconds of typing. */
  readonly time: number;
  readonly typed: number;
  readonly right: number;
  readonly kept: number;
}

/** The days with some practice, in order. A long run counts more than a short one. */
export function daysOf(runs: readonly Run[]): Day[] {
  const days = new Map<string, Day>();
  for (const { day, score } of runs) {
    const { time, typed, right, kept } = days.get(day) ?? { time: 0, typed: 0, right: 0, kept: 0 };
    days.set(day, {
      day,
      time: time + score.time,
      typed: typed + score.typed,
      right: right + score.right,
      kept: kept + score.kept,
    });
  }
  return [...days.values()].toSorted((a, b) => (a.day < b.day ? -1 : 1));
}

/** The runs whose text had never been typed before: whoever repeats a text learns that text. */
export function unseenOf(runs: readonly Run[]): Run[] {
  const seen = new Set<string>();
  return runs
    .toSorted((a, b) => a.at - b.at)
    .filter(({ lines }) => {
      let [fresh, all] = [0, 0];
      for (const line of lines) {
        all += line.length;
        if (!seen.has(line)) fresh += line.length;
      }
      for (const line of lines) seen.add(line);
      return 100 * fresh >= rules.unseen * all;
    });
}

/**
 * The runs that say how fast somebody is, on one keyboard: real language, never typed before, not
 * even on another one. A run where nothing was right has no speed.
 */
export function comparableOf(
  runs: readonly Run[],
  { language, layout }: Pick<Run, "language" | "layout">,
  sortOf: SortOf,
): Run[] {
  return unseenOf(runs.filter((run) => run.language === language)).filter(
    (run) =>
      run.layout === layout &&
      run.score.typed >= params.speed.shortest &&
      speedOf(run.score) > 0 &&
      sortOf(run) === "text",
  );
}

export interface Typical {
  /** Letters a minute, the middle one of the latest runs. */
  readonly speed: number;
  /** Eight runs out of ten are between these. */
  readonly low: number;
  readonly high: number;
  readonly runs: number;
}

/** The usual speed, never the best one. `comparable` comes from `comparableOf`. */
export function typicalOf(comparable: readonly Run[]): Typical | undefined {
  const latest = comparable.slice(-params.speed.window);
  return latest.length < rules.typicalFrom ? undefined : spreadOf(latest);
}

/** The middle speed of some runs, and between which eight out of ten are. */
export function spreadOf(runs: readonly Run[]): Typical {
  const speeds = runs.map(({ score }) => speedOf(score)).toSorted((a, b) => a - b);
  const at = (share: number) => {
    const place = share * (speeds.length - 1);
    const low = speeds[Math.floor(place)] ?? 0;
    return low + (place % 1) * ((speeds[Math.ceil(place)] ?? 0) - low);
  };
  return { speed: middleOf(speeds), low: at(0.1), high: at(0.9), runs: speeds.length };
}

export interface Progress {
  /**
   * `measuring`: there are not two periods to compare yet. `same`: no measurable change, which is
   * not the same as no change.
   */
  readonly state: "measuring" | "same" | "faster" | "slower";
  /** Percent, with the interval where it is 95 times out of 100. Not while measuring. */
  readonly change?: number;
  readonly low?: number;
  readonly high?: number;
  /**
   * Letters a minute in the two periods, and the middle day of each. `usual` is the middle one of
   * the runs, as in `Typical`: next to a usual speed a single bad day must not change it.
   */
  readonly before?: { readonly speed: number; readonly usual: number; readonly day: string };
  readonly now?: { readonly speed: number; readonly day: string };
  /**
   * New text still to type before the answer can change: letters, and days to spread them over.
   * Both are 0 when a change that matters would already have been seen.
   */
  readonly needed: { readonly letters: number; readonly days: number };
}

interface Period {
  readonly days: readonly Day[];
  readonly letters: number;
}

const periodOf = (days: readonly Day[]): Period => ({
  days,
  letters: days.reduce((sum, { typed }) => sum + typed, 0),
});
const enough = ({ days, letters }: Period) =>
  days.length >= rules.fewestDays && letters >= rules.letters;
const middleOne = ({ days }: Period) => days[Math.floor(days.length / 2)]?.day;

/**
 * Compares the latest days with those of `back` days before. For whoever has not been here that
 * long, with their first days. `comparable` comes from `comparableOf`.
 */
export function progressOf(
  comparable: readonly Run[],
  today: string,
  back: number = rules.back,
): Progress {
  const end = Date.parse(today);
  const age = ({ day }: Day) => (end - Date.parse(day)) / DAY;
  const days = daysOf(comparable).filter((day) => age(day) >= 0 && age(day) < back + rules.days);

  let before = periodOf(days.filter((day) => age(day) >= back));
  for (let length = 1; !enough(before) && length <= days.length; length++) {
    before = periodOf(days.slice(0, length));
  }
  const now = periodOf(days.slice(before.days.length).filter((day) => age(day) < rules.days));
  if (!enough(before) || !enough(now)) {
    // What there is belongs to the first period until that is full.
    const lacking = (period: Period) => ({
      letters: Math.max(0, rules.letters - period.letters),
      days: Math.max(0, rules.fewestDays - period.days.length),
    });
    const [one, other] = [lacking(before), lacking(now)];
    return {
      state: "measuring",
      needed: { letters: one.letters + other.letters, days: one.days + other.days },
    };
  }

  const [then, latest] = [middleDay(before), middleDay(now)];
  // How far days are from each other, starting from what most people show.
  const free = rules.doubt + before.days.length + now.days.length - 2;
  const variance = (rules.doubt * rules.noise ** 2 + then.squares + latest.squares) / free;
  const change = latest.speed - then.speed;
  const unit = studentAt95(free) * Math.sqrt(variance);
  const half = unit * Math.sqrt(1 / then.weight + 1 / latest.weight);
  const seen = Math.abs(percent(change)) >= rules.change && Math.abs(change) > half;
  // With this much in both periods, a change that matters could not hide any more.
  const matters = Math.log(1 + rules.change / 100);
  const first = new Set(before.days.map(({ day }) => day));
  const lacking =
    seen || half <= matters ? 0 : Math.max(1, 2 * (unit / matters) ** 2 - latest.weight);
  return {
    state: !seen ? "same" : change > 0 ? "faster" : "slower",
    change: percent(change),
    low: percent(change - half),
    high: percent(change + half),
    before: {
      speed: Math.exp(then.speed),
      usual: middleOf(
        comparable.filter(({ day }) => first.has(day)).map(({ score }) => speedOf(score)),
      ),
      day: middleOne(before) ?? today,
    },
    now: { speed: Math.exp(latest.speed), day: middleOne(now) ?? today },
    needed: { letters: DAILY * Math.ceil(lacking), days: Math.ceil(lacking / MOST) },
  };
}

const percent = (logs: number) => 100 * (Math.exp(logs) - 1);

/** Letters of new text that make a day worth one, and what a day can be worth: it has one mood. */
const DAILY = 200;
const MOST = 2;

/** The middle speed of a period, as a logarithm, and how far its days are from it. */
function middleDay({ days }: Period): { speed: number; weight: number; squares: number } {
  const seen = days.map(({ typed, kept, time }) => ({
    speed: Math.log(speedOf({ version: 1, typed, right: 0, kept, time })),
    weight: Math.min(typed / DAILY, MOST),
  }));
  const weight = seen.reduce((sum, day) => sum + day.weight, 0);
  const speed = seen.reduce((sum, day) => sum + day.weight * day.speed, 0) / weight;
  const squares = seen.reduce((sum, day) => sum + day.weight * (day.speed - speed) ** 2, 0);
  return { speed, weight, squares };
}

/** Half the width of the interval that holds 95 out of 100, for a few observations. */
function studentAt95(free: number): number {
  // Cornish and Fisher: right to the second decimal from six observations on.
  return 1.96 + 2.372 / free + 2.822 / free ** 2;
}

/** The share of a language, from 0 to 1, that can be typed with some letters only. */
export function shareOf(
  words: Iterable<readonly [word: string, frequency: number]>,
  known: ReadonlySet<string>,
): number {
  let [some, all] = [0, 0];
  for (const [word, frequency] of words) {
    all += frequency;
    if (Array.from(word).every((letter) => known.has(letter))) some += frequency;
  }
  return all > 0 ? some / all : 0;
}
