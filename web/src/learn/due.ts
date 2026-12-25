/**
 * What somebody knew and has not typed for a long time is not known for ever: it is measured again
 * after gaps that grow, and after a gap that went badly it starts again from the shortest one.
 * Letters count without their capitals. docs/research/metrics.md (L13) has the reasons.
 */
import params from "../../../shared/params.json" with { type: "json" };
import { daysBetween } from "../game/calendar";
import type { Numbers } from "../metrics/run";
import type { Run } from "../model";
import { isLook } from "./look";

const { days: GAPS } = params.due;

export interface Met {
  /** The last day when it was typed. */
  readonly last: string;
  /** Which of the gaps it has to hold through now. */
  readonly step: number;
  /** The day from which that gap is counted. */
  readonly from: string;
}

const typed = new WeakMap<Run, ReadonlySet<string>>();

/** For each code unit, the number of the last run that had it. */
const table = new Uint32Array(0x1_0000);
let count = 0;

/**
 * A clock can end a text long before its last line. Years of runs are millions of letters, read at
 * the first text of a visit: a table is ten times as quick as a set that is asked for each of them.
 */
function charactersOf(run: Run): ReadonlySet<string> {
  const before = typed.get(run);
  if (before) return before;
  const text = run.lines.join(run.glue).slice(0, run.score.typed).toLowerCase();
  const some = new Set<string>();
  count += 1;
  for (let at = 0; at < text.length; at++) {
    const code = text.charCodeAt(at);
    if (table[code] === count) continue;
    table[code] = count;
    some.add(text.charAt(at));
  }
  typed.set(run, some);
  return some;
}

/**
 * Every character that was typed. `numbers` are those of the runs whose key log is at hand: the
 * others can only say that a character was typed, not that it went wrong.
 */
export function metIn(
  runs: readonly Run[],
  numbers: readonly Pick<Numbers, "id" | "letters">[],
): ReadonlyMap<string, Met> {
  const known = new Map(numbers.map((one) => [one.id, one.letters]));
  const days = Map.groupBy(
    runs.filter(({ place }) => !isLook(place)),
    ({ day }) => day,
  );
  const met = new Map<string, Met>();
  for (const [day, some] of [...days].toSorted(([a], [b]) => (a < b ? -1 : 1))) {
    const strikes = new Map<string, [all: number, wrong: number]>();
    for (const run of some)
      for (const [character, all, wrong] of known.get(run.id) ?? []) {
        const [before, slips] = strikes.get(character.toLowerCase()) ?? [0, 0];
        strikes.set(character.toLowerCase(), [before + all, slips + wrong]);
      }
    for (const character of new Set(some.flatMap((run) => Array.from(charactersOf(run))))) {
      const [all, wrong] = strikes.get(character) ?? [0, 0];
      const before = met.get(character);
      if (!before || 100 * (all - wrong) < params.review.under * all)
        met.set(character, { last: day, step: 0, from: day });
      else if (daysBetween(before.from, day) >= gapOf(before))
        met.set(character, {
          last: day,
          step: Math.min(before.step + 1, GAPS.length - 1),
          from: day,
        });
      else met.set(character, { last: day, step: before.step, from: before.from });
    }
  }
  return met;
}

const gapOf = ({ step }: Met): number => GAPS[step] ?? Number.POSITIVE_INFINITY;

/** The characters among the known ones to measure again today: those of the longest ago first. */
export const dueOf = (
  met: ReadonlyMap<string, Met>,
  known: ReadonlySet<string>,
  today: string,
): readonly string[] =>
  [...new Set([...known].map((one) => one.toLowerCase()))]
    .flatMap((character) => {
      const one = met.get(character);
      const isDue = one && /\S/u.test(character) && daysBetween(one.last, today) >= gapOf(one);
      return isDue ? [{ character, last: one.last }] : [];
    })
    .toSorted((a, b) => (a.last < b.last ? -1 : Number(a.last > b.last)))
    .map(({ character }) => character);
