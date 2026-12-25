/** Whether the exercises for the slow pairs work: beside the pairs that were left without them. */
import params from "../../../shared/params.json" with { type: "json" };
import type { Numbers } from "./run";
import { chanceBelow, type Hand, isSlow, type PairTime, timesOf } from "./times";

const rules = params.compare;

export interface Comparison {
  /** How much the time of a pair has changed, as a rule: -0.12 is 12% less. */
  readonly trained: number;
  readonly left: number;
  /** Pairs still to be seen before there is an answer. */
  readonly missing: number;
  /** The trained ones have surely gained more. */
  readonly works: boolean;
}

/** `timesOf` draws a pair with few presses towards 1, and the ones without exercises have fewer. */
const slownessOf = ({ times, presses }: PairTime): number =>
  Math.log(times) * (1 + params.metrics.pair.doubt / presses);

/**
 * Follows every pair that was slow in one turn into the next. Slow pairs get better by themselves
 * too, because some of them only looked slow: that is the same in both halves. `turnOf` says when a
 * run was typed, `isLeft` which pairs had no exercises.
 */
export function comparisonOf(
  numbers: readonly Numbers[],
  hand: Hand,
  turnOf: (day: string) => number,
  isLeft: (pair: string, turn: number) => boolean,
): Comparison {
  const turns = Map.groupBy(numbers, ({ day }) => turnOf(day));
  const changes: { readonly trained: number[]; readonly left: number[] } = {
    trained: [],
    left: [],
  };
  for (const [turn, some] of turns) {
    const before = turns.get(turn - 1);
    if (!before) continue;
    const now = new Map(timesOf(some, hand).pairs.map((one) => [one.pair, one]));
    for (const one of timesOf(before, hand).pairs.filter(isSlow)) {
      const after = now.get(one.pair);
      if (after)
        changes[isLeft(one.pair, turn) ? "left" : "trained"].push(
          slownessOf(after) - slownessOf(one),
        );
    }
  }
  const [trained, left] = [spreadOf(changes.trained), spreadOf(changes.left)];
  const missing = Math.max(0, rules.pairs - trained.count) + Math.max(0, rules.pairs - left.count);
  return {
    trained: Math.exp(trained.mean) - 1,
    left: Math.exp(left.mean) - 1,
    missing,
    works:
      missing === 0 &&
      chanceBelow((left.mean - trained.mean) / Math.sqrt(trained.doubt + left.doubt)) > rules.sure,
  };
}

/** The mean, and the variance that chance gives to it. */
function spreadOf(values: readonly number[]) {
  const count = values.length;
  const mean = values.reduce((sum, value) => sum + value, 0) / Math.max(1, count);
  const all = values.reduce((sum, value) => sum + (value - mean) ** 2, 0);
  return { count, mean, doubt: all / Math.max(1, count - 1) / Math.max(1, count) };
}
