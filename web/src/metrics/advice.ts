/**
 * The one thing to work on, or nothing. Every cause has a part that is normal: only what goes
 * beyond it could come back, and only that is counted. docs/research/metrics.md has the limits.
 */
import params from "../../../shared/params.json" with { type: "json" };
import type { Lost, Numbers } from "./run";
import { type Hand, slowerBy, timesOf } from "./times";

const { advice: rules, metrics } = params;

/**
 * `mistakes`: too many of them. `eyes`: they are noticed late, as happens to whoever looks at the
 * keys; nobody can see the eyes, so words must not say more than that. `pairs` and `letters`: some
 * are slower than the others. The rest are slow for this person: the beginning of words, capitals,
 * digits, some marks, the space bar.
 */
export type AdviceKind =
  | "mistakes"
  | "eyes"
  | "pairs"
  | "letters"
  | "starts"
  | "capitals"
  | "digits"
  | "marks"
  | "space";

export interface Advice {
  readonly what: AdviceKind;
  /** Seconds in a minute of typing that could come back, at most: not a promise. */
  readonly seconds: number;
  /**
   * The number behind it: mistakes out of 100 letters for `mistakes`, presses before one is
   * noticed for `eyes`, times the usual pace for everything else.
   */
  readonly amount: number;
  /** The pairs, the letters or the marks that it is about, the worst first. Three at most. */
  readonly on: readonly string[];
}

/** Runs that can say where time goes. */
type Measured = Numbers & Required<Pick<Numbers, "lost">>;

/**
 * `numbers` are the latest runs on one keyboard. One evening proves nothing, so the runs have to
 * agree and to come from different days. `isTrained` says which pairs may have exercises now.
 */
export function adviceOf(
  numbers: readonly Numbers[],
  hand: Hand,
  isTrained: (pair: string) => boolean = () => true,
): Advice | undefined {
  const runs = numbers.filter(
    (one): one is Measured => one.lost !== undefined && one.sort !== "paced",
  );
  if (runs.length < rules.runs || new Set(runs.map(({ day }) => day)).size < 2) return undefined;
  const minutes = runs.reduce((sum, { time }) => sum + time, 0) / 60_000;
  const found: Advice[] = [];
  const offer = (what: AdviceKind, ms: number, amount: number, on: readonly string[] = []) => {
    const seconds = ms / 1000 / minutes;
    if (seconds >= rules.seconds) found.push({ what, seconds, amount, on });
  };
  /** Only the worst three, and only their time: nobody can think of more. */
  const offerSome = (what: AdviceKind, all: readonly Slow[]) => {
    const worst = all.toSorted((a, b) => b.ms - a.ms).slice(0, 3);
    const [first] = worst;
    if (!first) return;
    const ms = worst.reduce((sum, one) => sum + one.ms, 0);
    offer(
      what,
      ms,
      first.times,
      worst.map(({ name }) => name),
    );
  };

  const starts = beyond(runs, ({ lost }) => lost.starts, rules.starts);
  const late = lateness(runs);
  if (late) {
    // Whoever looks down also looks up again before each word: one habit, one advice.
    offer("eyes", late.ms + (starts?.ms ?? 0), late.presses);
  } else if (starts) offer("starts", starts.ms, starts.times);

  const mistakes = tooMany(runs);
  if (mistakes) offer("mistakes", mistakes.ms, mistakes.slips);

  // A capital takes two presses, and most of them begin a word.
  const usualStart = timesPace(runs, ({ lost }) => lost.starts);
  const capitals = beyond(runs, ({ lost }) => lost.capitals, Math.max(1, usualStart) + rules.press);
  if (capitals) offer("capitals", capitals.ms, capitals.times);
  const space = beyond(runs, ({ lost }) => lost.space, rules.space);
  if (space) offer("space", space.ms, space.times);

  const { pairs, letters } = timesOf(runs, hand, rules.slower);
  const slow = letters
    .filter(({ sure, everywhere }) => Math.min(sure, everywhere) > rules.slowerSure)
    .map(({ letter, times, ms }) => ({ name: letter, times, ms }));
  offerSome("letters", slow);
  offerSome(
    "pairs",
    pairs
      .filter(({ sure, pair }) => sure > rules.slowerSure && isTrained(pair))
      .map(({ pair, times, ms }) => ({ name: pair, times, ms }))
      .filter(({ name }) => !slow.some((letter) => name.endsWith(letter.name))),
  );

  const marks = slowMarks(runs);
  const digits = marks.find(({ name }) => name === DIGITS);
  if (digits) offer("digits", digits.ms, digits.times);
  offerSome(
    "marks",
    marks.filter(({ name }) => name !== DIGITS),
  );

  return found.toSorted((a, b) => b.seconds - a.seconds)[0];
}

/** Something slow: how many times the usual pace, and the milliseconds that it takes away. */
interface Slow {
  readonly name: string;
  readonly times: number;
  readonly ms: number;
}

/** Whether the runs agree that a sum of something is above nothing. */
function agree(amounts: readonly { readonly amount: number; readonly weight: number }[]): boolean {
  const seen = amounts.filter(({ weight }) => weight > 0);
  if (seen.length < rules.runs) return false;
  const total = seen.reduce((sum, { amount }) => sum + amount, 0);
  const each = total / seen.reduce((sum, { weight }) => sum + weight, 0);
  const squares = seen.reduce((sum, { amount, weight }) => sum + (amount - each * weight) ** 2, 0);
  return total > rules.sure * Math.sqrt((squares * seen.length) / (seen.length - 1));
}

/** How many times the usual pace a cause takes, all together. */
function timesPace(runs: readonly Measured[], causeOf: (run: Measured) => Lost): number {
  let [ms, usual] = [0, 0];
  for (const run of runs) {
    const [presses, more] = causeOf(run);
    usual += presses * run.pace;
    ms += more;
  }
  return usual > 0 ? 1 + ms / usual : 1;
}

/** The time that a cause takes beyond so many times the usual pace, if it surely does. */
function beyond(
  runs: readonly Measured[],
  causeOf: (run: Measured) => Lost,
  limit: number,
): { readonly ms: number; readonly times: number } | undefined {
  const parts = runs.map((run) => {
    const [presses, ms] = causeOf(run);
    const weight = presses * run.pace;
    return { presses, weight, amount: ms - (limit - 1) * weight };
  });
  const presses = parts.reduce((sum, part) => sum + part.presses, 0);
  if (presses < rules.events || !agree(parts)) return undefined;
  return {
    ms: parts.reduce((sum, { amount }) => sum + amount, 0),
    times: timesPace(runs, causeOf),
  };
}

/** The time that would come back with a normal number of mistakes. */
function tooMany(runs: readonly Measured[]) {
  const allowed = rules.slips / 100;
  const parts = runs.map(({ typed, right }) => ({
    amount: typed - right - allowed * typed,
    weight: typed,
  }));
  const typed = runs.reduce((sum, run) => sum + run.typed, 0);
  const slips = runs.reduce((sum, run) => sum + run.typed - run.right, 0);
  if (slips < rules.events || !agree(parts)) return undefined;
  const ms = runs.reduce((sum, { lost }) => sum + lost.mistakes[1], 0);
  return { ms: ms * (1 - (allowed * typed) / slips), slips: (100 * slips) / typed };
}

/** The time between a mistake and the moment when it is noticed, beyond the usual few presses. */
function lateness(runs: readonly Measured[]) {
  let [times, presses, ms] = [0, 0, 0];
  for (const { noticed } of runs) {
    times += noticed[0];
    presses += noticed[1];
    ms += noticed[2];
  }
  const parts = runs.map(({ noticed }) => ({
    amount: noticed[1] - rules.late * noticed[0],
    weight: noticed[0],
  }));
  if (times < rules.events || !agree(parts)) return undefined;
  return { ms: ms * (1 - (rules.late * times) / presses), presses: presses / times };
}

const DIGITS = "0";

/** Marks that take more than their due, one by one, and the digits all together. */
function slowMarks(runs: readonly Measured[]): Slow[] {
  const sums = new Map<string, { presses: number; logs: number; usual: number }>();
  for (const { letters, pace } of runs) {
    for (const [character, , , presses, logs] of letters) {
      if (presses === 0 || /^[\p{L}\s]/u.test(character)) continue;
      const name = /^\p{Nd}/u.test(character) ? DIGITS : character;
      let row = sums.get(name);
      if (!row) sums.set(name, (row = { presses: 0, logs: 0, usual: 0 }));
      row.presses += presses;
      row.logs += logs;
      row.usual += presses * pace;
    }
  }
  return [...sums].flatMap(([name, { presses, logs, usual }]) => {
    const own = logs / (presses + metrics.pair.doubt);
    // What stands before a mark is always something else, so its times are further apart.
    const variance = (2 * metrics.spread) / (presses + metrics.pair.doubt);
    if (presses < rules.events || slowerBy(rules.marks, own, variance) <= rules.slowerSure)
      return [];
    const times = Math.exp(own);
    return [{ name, times, ms: usual * (times - rules.marks) }];
  });
}
