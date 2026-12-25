/** When to get up: hands that never rest end up hurting. */
import params from "../../../shared/params.json";
import type { Run } from "../model";

const MINUTE = 60_000;
const { every, lasting } = params.rest;

/** Without what was waited in the middle of it: whoever goes away during a run has rested too. */
const endOf = ({ at, score }: Run) => at + score.time;

/**
 * Minutes in a row, when the last run has just completed another half hour, or 0. They begin with
 * the first run that has a rest before it. `runs` are the ones before, the oldest first.
 */
export function unrested(runs: readonly Run[], last: Run): number {
  let begun = last.at;
  let before: number | undefined;
  for (const run of runs.toReversed()) {
    // Another device may have a clock that is ahead.
    if (run.at > begun) continue;
    if (begun - endOf(run) >= lasting * MINUTE) break;
    before ??= endOf(run);
    begun = run.at;
  }
  const times = (at: number) => Math.floor((at - begun) / (every * MINUTE));
  const now = times(endOf(last));
  return now > times(before ?? begun) ? now * every : 0;
}
