/** Which pairs of letters, letters and fingers take one person longer than their others. */
import params from "../../../shared/params.json" with { type: "json" };
import { middleOf, type Numbers } from "./run";

const rules = params.metrics;

/** One press of a keyboard, and where it is. `web/src/learn/measure.ts` gives them. */
export interface Reach {
  readonly finger: number;
  /** Rows from the top, and leaning columns: `1 Q A Z` is one. */
  readonly row: number;
  readonly lane: number;
  readonly shift: boolean;
  readonly altGr: boolean;
}

/** The presses that give a character on the keyboard in use: two with a dead key. */
export type Hand = (character: string) => readonly Reach[];

/** What the numbers say about the time of something. */
export interface Slowness {
  readonly presses: number;
  /**
   * How many times the usual pace of this person, for a movement of that kind. Few presses pull it
   * towards 1: nothing has been seen yet.
   */
  readonly times: number;
  /**
   * How sure it is, from 0 to 1, that it is really slower than usual: by more than a tenth, unless
   * another limit was asked for.
   */
  readonly sure: number;
  /** Milliseconds beyond the usual pace, all together. Negative when it is faster. */
  readonly ms: number;
}

export interface PairTime extends Slowness {
  readonly pair: string;
}

export interface LetterTime extends Slowness {
  readonly letter: string;
  /** How sure it still is without the slowest of its pairs: then it is the letter, not the pair. */
  readonly everywhere: number;
}

export interface WordTime extends Slowness {
  /** Its `presses` are the times that it was typed. */
  readonly word: string;
}

export interface FingerTime extends Slowness {
  /** From the left little finger, 0, to the right one, 9: the one that should strike those keys. */
  readonly finger: number;
}

/** Everything here has enough presses to say something. The rest is still being measured. */
export interface Times {
  /** Milliseconds for a letter inside a word, as a rule; 0 when nothing is known. */
  readonly pace: number;
  /** The slowest first, by the time that they take away. */
  readonly pairs: readonly PairTime[];
  readonly letters: readonly LetterTime[];
  readonly fingers: readonly FingerTime[];
  /** 0 is the left hand, 1 the right one. */
  readonly hands: readonly (Slowness & { readonly hand: number })[];
  /** Counted as in `Reach`. There are no digits here: they are not in words. */
  readonly rows: readonly (Slowness & { readonly row: number })[];
  /** Slower than their length and their letters explain. */
  readonly words: readonly WordTime[];
  /** Share of the letters inside words whose pair is among `pairs`, from 0 to 1. */
  readonly measured: number;
}

/** The latest runs on a keyboard: enough to say something, and not what somebody was months ago. */
export function recentOf(numbers: readonly Numbers[], layout: string): Numbers[] {
  const latest: Numbers[] = [];
  let typed = 0;
  for (const one of numbers.toSorted((a, b) => b.at - a.at)) {
    if (one.layout !== layout) continue;
    if (typed >= rules.recent) break;
    latest.push(one);
    if (one.sort !== "paced") typed += one.typed;
  }
  return latest.toReversed();
}

/** The chance that something of the normal distribution is below `z`. */
export function chanceBelow(z: number): number {
  // Abramowitz and Stegun, 26.2.17: wrong by less than one in ten million.
  const t = 1 / (1 + 0.231_641_9 * Math.abs(z));
  const tail =
    (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) *
    t *
    (0.319_381_530 +
      t * (-0.356_563_782 + t * (1.781_477_937 + t * (-1.821_255_978 + t * 1.330_274_429))));
  return z > 0 ? 1 - tail : tail;
}

/** The kinds of movement. Each has a usual time of its own: one finger twice is never quick. */
type Movement = "again" | "finger" | "hand" | "hands";

function movementOf(from: Reach, to: Reach): Movement {
  if (from.row === to.row && from.lane === to.lane) return "again";
  if (from.finger === to.finger) return "finger";
  return from.finger < 5 === to.finger < 5 ? "hand" : "hands";
}

interface Pair {
  readonly first: string;
  readonly second: string;
  readonly movement: Movement;
  readonly finger: number;
  readonly row: number;
  presses: number;
  /** Logarithms of its times, without what its runs have of their own. */
  logs: number;
  /** How much slower than its movement, drawn towards nothing when there are few presses. */
  own: number;
}

/**
 * More presses than this do not make a pair more usual: a drill is full of the slowest ones. With so
 * many, the usual time of a movement counts as much as that of all of them.
 */
const PLENTY = 50;
/** Each round gets nearer to the numbers that fit both the runs and the pairs. */
const ROUNDS = 6;

const weightOf = ({ presses }: Pair) => Math.min(presses, PLENTY);

/** The time of the pair in the middle, where the frequent ones count more. */
function usualOf(pairs: readonly Pair[]): number {
  const sorted = pairs
    .map((pair) => [pair.logs / pair.presses, weightOf(pair)] as const)
    .toSorted(([a], [b]) => a - b);
  let left = sorted.reduce((sum, [, weight]) => sum + weight, 0) / 2;
  return sorted.find(([, weight]) => (left -= weight) <= 0)?.[0] ?? 0;
}

const lengthOf = (word: string) => Array.from(word).length;
const worst = (a: Slowness, b: Slowness) => b.ms - a.ms;

/**
 * Looks at all the pairs together, because runs are not alike: one was typed on a tired evening,
 * another is made only of the slowest pair, which is then the usual one. What every run and every
 * movement have of their own is taken away first, and what is left belongs to the pair.
 */
export function timesOf(
  numbers: readonly Numbers[],
  hand: Hand,
  slower: number = rules.pair.slower,
): Times {
  const pairs = new Map<string, Pair>();
  const runs = numbers.flatMap((one) => {
    if (one.sort === "paced") return [];
    const rows = one.pairs.flatMap(([first, second, presses, logs]) => {
      const key = `${first}${second}`;
      let pair = pairs.get(key);
      if (!pair) {
        const from = hand(first).at(-1);
        const [to, more] = hand(second);
        // With a dead key, or something to hold down, it is more than a pair of keys.
        if (!from || !to || more || to.shift || to.altGr) return [];
        pair = {
          first,
          second,
          movement: movementOf(from, to),
          finger: to.finger,
          row: to.row,
          presses: 0,
          logs: 0,
          own: 0,
        };
        pairs.set(key, pair);
      }
      pair.presses += presses;
      return [{ pair, presses, logs }];
    });
    const presses = rows.reduce((sum, row) => sum + row.presses, 0);
    const { words } = one;
    return presses > 0 ? [{ rows, presses, words, usual: Math.log(one.pace), own: 0 }] : [];
  });

  const all = [...pairs.values()];
  const groups = [...Map.groupBy(all, ({ movement }) => movement)];
  const usual = new Map<Movement, number>();
  const expected = (pair: Pair) => (usual.get(pair.movement) ?? 0) + pair.own;
  let middle = 0;
  for (let round = 0; round < ROUNDS; round++) {
    for (const pair of all) pair.logs = 0;
    for (const run of runs) {
      let sum = 0;
      for (const { pair, presses, logs } of run.rows) sum += logs - presses * expected(pair);
      run.own = sum / run.presses;
      for (const { pair, presses, logs } of run.rows) pair.logs += logs - presses * run.own;
    }
    middle = usualOf(all);
    for (const [movement, group] of groups) {
      const weight = group.reduce((sum, pair) => sum + weightOf(pair), 0);
      const own = (weight * usualOf(group) + PLENTY * middle) / (weight + PLENTY);
      usual.set(movement, own);
      for (const pair of group) {
        pair.own = (pair.logs - pair.presses * own) / (pair.presses + rules.pair.doubt);
      }
    }
  }

  const total = all.reduce((sum, { presses }) => sum + presses, 0);
  /** Together with the usual time of a movement, which is a share of it, it gives milliseconds. */
  const pace = Math.exp(
    runs.reduce((sum, run) => sum + (run.usual + run.own) * run.presses, 0) / Math.max(total, 1),
  );
  const variance = varianceOf(numbers);
  const slowness = (group: readonly Pair[], doubt: number): Slowness => {
    const presses = group.reduce((sum, pair) => sum + pair.presses, 0);
    const beyond = group.reduce(
      (sum, pair) => sum + pair.logs - pair.presses * (usual.get(pair.movement) ?? 0),
      0,
    );
    const own = beyond / (presses + doubt);
    const usually = group.reduce(
      (sum, pair) => sum + pair.presses * Math.exp(usual.get(pair.movement) ?? 0),
      0,
    );
    return {
      presses,
      times: Math.exp(own),
      sure: slowerBy(slower, own, variance / (presses + doubt)),
      ms: pace * usually * (Math.exp(own) - 1),
    };
  };
  const together = <Key>(keyOf: (pair: Pair) => Key) =>
    [...Map.groupBy(all, keyOf)].filter(
      ([, group]) => group.reduce((sum, { presses }) => sum + presses, 0) >= rules.letter.presses,
    );

  /** A letter may look slow only because of one pair. */
  const withoutWorst = (group: readonly Pair[]): number => {
    const [, ...rest] = group.toSorted((a, b) => b.presses * b.own - a.presses * a.own);
    const { presses, sure } = slowness(rest, rules.letter.doubt);
    return presses < rules.pair.presses ? 0 : sure;
  };

  /** The first two are the logarithms of a word, without what its runs have of their own. */
  const words = new Map<string, { times: number; start: number; inside: number }>();
  for (const run of runs)
    for (const [word, times, start, inside] of run.words) {
      const sum = words.get(word) ?? { times: 0, start: 0, inside: 0 };
      sum.times += times;
      sum.start += start - times * run.own;
      sum.inside += inside - times * (lengthOf(word) - 1) * run.own;
      words.set(word, sum);
    }
  const first = middleOf([...words.values()].map(({ times, start }) => start / times));
  const slowWords = [...words].flatMap(([word, { times, start, inside }]): WordTime[] => {
    const letters = Array.from(word);
    const presses = times * letters.length;
    if (times < rules.word.times || presses < rules.pair.presses) return [];
    // What the word itself has given to its pairs is not a reason for it to be slow.
    const each = inside / (presses - times);
    let [beyond, usually] = [start - times * first, times * Math.exp(first)];
    for (const [at, second] of letters.entries()) {
      if (at === 0) continue;
      const pair = pairs.get(`${letters[at - 1]}${second}`);
      if (!pair) return [];
      const movement = usual.get(pair.movement) ?? 0;
      const others = Math.max(0, pair.presses - times);
      const own = (pair.logs - times * each - others * movement) / (others + rules.pair.doubt);
      beyond += times * (each - movement - own);
      usually += times * Math.exp(movement + own);
    }
    const own = beyond / (presses + rules.word.doubt);
    return [
      {
        word,
        presses: times,
        times: Math.exp(own),
        sure: slowerBy(slower, own, variance / (presses + rules.word.doubt)),
        ms: pace * usually * (Math.exp(own) - 1),
      },
    ];
  });

  const known = all.filter(({ presses }) => presses >= rules.pair.presses);
  return {
    pace: total > 0 ? pace * Math.exp(middle) : 0,
    pairs: known
      .map((pair) => ({ pair: pair.first + pair.second, ...slowness([pair], rules.pair.doubt) }))
      .toSorted(worst),
    letters: together(({ second }) => second)
      .map(([letter, group]) =>
        Object.assign(slowness(group, rules.letter.doubt), {
          letter,
          everywhere: withoutWorst(group),
        }),
      )
      .toSorted(worst),
    fingers: together(({ finger }) => finger)
      .map(([finger, group]) => Object.assign(slowness(group, rules.letter.doubt), { finger }))
      .toSorted(worst),
    hands: together(({ finger }) => (finger < 5 ? 0 : 1)).map(([side, group]) =>
      Object.assign(slowness(group, rules.letter.doubt), { hand: side }),
    ),
    rows: together(({ row }) => row).map(([row, group]) =>
      Object.assign(slowness(group, rules.letter.doubt), { row }),
    ),
    words: slowWords.toSorted(worst),
    measured: known.reduce((sum, { presses }) => sum + presses, 0) / Math.max(total, 1),
  };
}

/** The chance that something is slower than `times`, when `own` is known with that variance. */
export const slowerBy = (times: number, own: number, variance: number): number =>
  chanceBelow((own - Math.log(times)) / Math.sqrt(variance));

/** How far the presses of one pair are from each other, in the runs of this person. */
function varianceOf(numbers: readonly Numbers[]): number {
  // As if this many had already been seen with the spread that most people have.
  const before = 100;
  let sum = before * rules.spread;
  let free = before;
  for (const { spread, pairs, sort } of numbers) {
    if (sort === "paced") continue;
    sum += spread[2] - pairs.reduce((total, [, , n, logs]) => total + logs ** 2 / n, 0);
    free += spread[0] - pairs.length;
  }
  return sum / free;
}

/** The pairs to look for in the texts to come, the worst first: `TextRequest.slow` wants these. */
export const slowPairs = ({ pairs }: Times): string[] =>
  pairs.filter(isSlow).map(({ pair }) => pair);

/** Whether it surely takes longer than it should. */
export const isSlow = ({ sure }: Pick<Slowness, "sure">): boolean => sure > rules.pair.sure;

/** Dozens of words are looked at together, each typed a few times: chance alone makes some slow. */
export const isSlowWord = ({ sure }: Pick<Slowness, "sure">): boolean => sure > rules.word.sure;
