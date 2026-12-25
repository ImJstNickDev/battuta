/**
 * What there is to type without the path, and what the past says about it. The kind of a thing, and
 * how hard it was, are in the place of its run: `test:60s.sentences`, `game:rain.7`, `code:python`.
 */
import { accuracyOf, LETTERS_IN_A_WORD, partsOf, type Run, speedOf } from "../model";

export interface Test {
  readonly amount: number;
  /** Seconds, or words. */
  readonly unit: "s" | "w";
  readonly of: "words" | "sentences";
  /** Typed without looking at the keys: it is compared with the usual speed, and is no part of it. */
  readonly covered?: boolean;
}

export const TESTS: readonly Pick<Test, "amount" | "unit">[] = [
  ...[15, 30, 60, 120].map((amount) => ({ amount, unit: "s" as const })),
  ...[25, 50, 100].map((amount) => ({ amount, unit: "w" as const })),
];

export const GAMES = ["rain", "echo", "beat"] as const;
export type Game = (typeof GAMES)[number];

export const testPlace = ({ amount, unit, of, covered }: Test): string =>
  `test:${amount}${unit}${of === "words" ? "" : `.${of}`}${covered ? ".covered" : ""}`;

/** The same text a second time is quicker: it does not count among the tests of its kind. */
export const AGAIN = ".again";

export function testAt(place: string): Test | undefined {
  const [, amount, unit, of, covered] =
    /^test:(\d+)([sw])(?:\.(sentences))?(?:\.(covered))?(?:\.again)?$/u.exec(place) ?? [];
  const known = TESTS.find((test) => String(test.amount) === amount && test.unit === unit);
  return known && { ...known, of: of ? "sentences" : "words", ...(covered && { covered: true }) };
}

/** The first one is at the end of the first questions: `start:it.covered`. */
export const isCovered = (place: string): boolean => /^(?:start|test):.*\.covered\b/u.test(place);

/** Which of the four things to do on the page a run belongs to. */
export type Kind = "test" | "text" | "game" | "code";

export function kindAt(place: string): Kind | undefined {
  const [kind = ""] = partsOf(place);
  return kind === "test" || kind === "text" || kind === "game" || kind === "code"
    ? kind
    : undefined;
}

/** The last run of a kind, or of any of the four. */
export const lastRun = (runs: readonly Run[], kind?: Kind): Run | undefined =>
  runs.findLast(({ place }) => (kind ? kindAt(place) === kind : kindAt(place) !== undefined));

/** Tests that count for the usual speed, and how many it takes before there is one. */
const [LATEST, ENOUGH] = [10, 3];

export interface Usual {
  /** The runs of this kind before this one, the last one at the end: ten at most. */
  readonly runs: readonly Run[];
  /** Letters a minute, or nothing while there are too few of them. */
  readonly speed?: number;
  /** Tests still missing to know it. */
  readonly missing: number;
}

/**
 * The speed that somebody has as a rule in the tests of one kind: the middle one of the latest.
 * Never the best one: out of twenty tests the best is mostly luck.
 */
export function usualIn(run: Run, runs: readonly Run[]): Usual {
  const place = run.place.replace(AGAIN, "");
  const same = runs
    .filter(
      (one) =>
        one.place === place &&
        one.language === run.language &&
        one.layout === run.layout &&
        one.id !== run.id &&
        one.at <= run.at,
    )
    .slice(-LATEST);
  const speeds = same.map(({ score }) => speedOf(score)).toSorted((a, b) => a - b);
  const half = speeds.length / 2;
  const speed = ((speeds[Math.ceil(half) - 1] ?? 0) + (speeds[Math.floor(half)] ?? 0)) / 2;
  return same.length < ENOUGH
    ? { runs: same, missing: ENOUGH - same.length }
    : { runs: same, speed, missing: 0 };
}

/** Words a minute that a level of a game asks for. */
export const tempoOf = (level: number): number => 8 + 2 * level;

/** Out of 100: the words that did not touch the ground, or the letters right. */
export const PASSED = 90;

export const passed = ({ score }: Run): boolean =>
  score.words ? 100 * score.words.taken >= PASSED * score.words.all : accuracyOf(score) >= PASSED;

export const gamePlace = (game: Game, level: number): string => `game:${game}.${level}`;

export const levelIn = ({ place }: Run): number => Number(partsOf(place)[2]) || 1;

/**
 * The level to play now. The first one is a little slower than somebody types as a rule. Until a
 * level is won they go down, then up.
 */
export function levelOf(game: Game, runs: readonly Run[], usual: number): number {
  const played = runs.filter(({ place }) => place.startsWith(`game:${game}.`));
  if (played.length === 0)
    return Math.max(1, Math.floor(((usual / LETTERS_IN_A_WORD) * 0.8 - tempoOf(0)) / 2));
  const won = played.filter(passed).map(levelIn);
  return won.length > 0 ? Math.max(...won) + 1 : Math.max(1, Math.min(...played.map(levelIn)) - 1);
}

/** Letters wrong at the first strike, the ones that went wrong more often first. */
export function wrongIn(
  letters: readonly string[],
  slipped: readonly boolean[],
): readonly { readonly letter: string; readonly times: number }[] {
  const times = new Map<string, number>();
  for (const [at, letter] of letters.entries())
    if (slipped[at]) times.set(letter, (times.get(letter) ?? 0) + 1);
  return Array.from(times, ([letter, count]) => ({ letter, times: count })).toSorted(
    (a, b) => b.times - a.times,
  );
}
