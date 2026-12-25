/**
 * Do exercises on slow pairs help? Half of the slow pairs had none, in turns, and the halves were
 * drawn by chance: so whatever else makes somebody quicker does the same to both.
 * docs/research/metrics.md has the reasons, and what it says about simulated people.
 */
import params from "../../../shared/params.json" with { type: "json" };
import type { Numbers } from "./run";
import { type Hand, slowPairs, type Times, timesOf } from "./times";

const rules = params.compare;
const { doubt } = params.metrics.pair;

export interface Turns {
  readonly turnOf: (day: string) => number;
  readonly beginningOf: (turn: number) => string;
  /** Another `draw` divides the pairs in another way. */
  readonly isLeft: (pair: string, turn: number, draw?: number) => boolean;
}

/** What slow pairs gain between the last weeks of two turns: 0.12 is 12% more speed. */
export interface Comparison {
  readonly trained: number;
  readonly left: number;
}

/** What a slow pair gained inside a turn, as a logarithm. */
interface Gain {
  readonly pair: string;
  readonly gain: number;
  /** How much is known about it: the strikes of the two weeks. */
  readonly weight: number;
}

/**
 * Nothing until the difference is larger than what chance gives. `numbers` are those of the runs on
 * one keyboard, whatever their language. An exercise repeats its words, and a word that comes back
 * is quicker: only those that are `whole` texts say how quick a pair is.
 */
export function comparisonOf(
  numbers: readonly Numbers[],
  isWhole: (one: Numbers) => boolean,
  hand: Hand,
  { turnOf, beginningOf, isLeft }: Turns,
  today: string,
): Comparison | undefined {
  const now = turnOf(today);
  const gains: (readonly [turn: number, gains: readonly Gain[]])[] = [];
  for (let turn = now - rules.latest; turn < now; turn++) {
    gains.push([turn, gainsIn(numbers, isWhole, hand, beginningOf(turn))]);
  }

  /** The gains with the halves of a draw, and how many turns had both. */
  const compare = (draw: number) => {
    let [trained, left, all, count] = [0, 0, 0, 0];
    for (const [turn, some] of gains) {
      const [on, off] = [
        [0, 0],
        [0, 0],
      ] as [[number, number], [number, number]];
      for (const { pair, gain, weight } of some) {
        const half = isLeft(pair, turn, draw) ? off : on;
        half[0] += weight;
        half[1] += weight * gain;
      }
      if (on[0] === 0 || off[0] === 0) continue;
      const weight = (on[0] * off[0]) / (on[0] + off[0]);
      trained += (weight * on[1]) / on[0];
      left += (weight * off[1]) / off[0];
      all += weight;
      count++;
    }
    return { trained: trained / all, left: left / all, turns: count };
  };

  const real = compare(0);
  if (real.turns < rules.turns) return undefined;
  const difference = Math.abs(real.trained - real.left);
  // If exercises did nothing, any other halves would differ as much: how many of them do?
  let more = 1;
  for (let draw = 1; draw <= rules.draws; draw++) {
    const { trained, left } = compare(draw);
    if (!(Math.abs(trained - left) < difference)) more++;
  }
  if (more > rules.chance * (rules.draws + 1)) return undefined;
  const [trained, left] = [shareOf(real.trained), shareOf(real.left)];
  return trained === left ? undefined : { trained, left };
}

/** To the hundredth, as it is written. */
const shareOf = (logs: number) => Math.round(100 * (Math.exp(logs) - 1)) / 100;

const DAY = 86_400_000;

/**
 * How much quicker the slow pairs were at the end of a turn than at the end of the one before. The
 * runs that say how quick they were are not those that chose them: a pair chosen for a slow week
 * would be quicker in the next one by itself.
 */
function gainsIn(
  numbers: readonly Numbers[],
  isWhole: (one: Numbers) => boolean,
  hand: Hand,
  beginning: string,
): Gain[] {
  const half = rules.days / 2;
  /** Days from the beginning of the turn. */
  const between = (from: number, to: number) =>
    numbers.filter(({ day }) => {
      const at = (Date.parse(day) - Date.parse(beginning)) / DAY;
      return at >= from && at < to;
    });
  const [from, to] = [between(-half, 0), between(half, rules.days)].map((some) =>
    logsOf(timesOf(some.filter(isWhole), hand)),
  );
  if (!from?.size || !to?.size) return [];
  return slowPairs(timesOf(between(-2 * rules.days, -half), hand))
    .slice(0, rules.pairs)
    .flatMap((pair) => {
      const [before, after] = [from.get(pair), to.get(pair)];
      if (!before || !after) return [];
      const weight = (before.presses * after.presses) / (before.presses + after.presses);
      return [{ pair, gain: before.log - after.log, weight }];
    });
}

/** The time of each pair, as a logarithm. */
const logsOf = ({ pace, pairs }: Times) =>
  new Map(
    pairs.map(({ pair, presses, times }) => {
      // `times` is drawn towards 1 when there are few presses, and exercises bring more of them.
      const own = (Math.log(times) * (presses + doubt)) / presses;
      return [pair, { presses, log: Math.log(pace) + own }] as const;
    }),
  );
