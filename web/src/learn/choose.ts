/** Which words and sentences go into a text, and how often. */
import type { HandOf } from "./groups";
import { CLOSED, type Item, wrap } from "./lines";
import { densityOf, hasAny, type Pool, ranked, type Reader } from "./pools";
import { braid, chain, type Dice, diceOf, forever, hash, once, shuffled } from "./random";
import type { Seen } from "./seen";
import type { Course, Stop, StopKind, Unit } from "./types";

/** Letters that even the slowest get. */
export const FEWEST = 40;

/** What a recipe works with. */
export interface Kitchen extends Reader {
  readonly course: Course;
  readonly stop: Stop;
  readonly seen: Seen;
  readonly seed: number;
  readonly letters: number;
  readonly handOf: HandOf;
  readonly fingerOn: (character: string) => number;
  /** The letters that can be typed, without capitals, digits and marks. */
  readonly alphabet: readonly string[];
}

/**
 * The challenge asks what the other stops have not shown: a third of the items is kept for it,
 * always the same third of a `shelf`, when at least `least` remain on its side.
 */
export function reserved(
  { stop, unit }: Pick<Kitchen, "stop" | "unit">,
  items: readonly string[],
  least: number,
  shelf = unit.id,
): readonly string[] {
  if (items.length < least * 3.5) return items;
  const forChallenge = stop.kind === "challenge";
  return items.filter((item) => (hash(`${shelf} ${item}`) % 3 === 0) === forChallenge);
}

/** Words for each slow pair, or rare letter: fewer would soon be the same ones in every text. */
export const FOR_A_PAIR = 36;

/** Puts apart the words that have most of the slow pairs, some for each: nearly all have one. */
export function slowFirst({ slow }: Reader, items: readonly string[]): Pool {
  const density = densityOf(slow);
  // Of a short list 36 would be nearly every word, slow or not.
  const each = Math.min(FOR_A_PAIR, Math.max(12, Math.ceil(items.length / 12)));
  const main = new Set(
    slow.flatMap((pair) =>
      ranked(
        items.filter((item) => hasAny(item, [pair])),
        density,
      ).slice(0, each),
    ),
  );
  const rest = items.filter((item) => !main.has(item));
  // A few that are left alone would come back in every line.
  return rest.length < 12 ? { main: items, rest: [] } : { main: [...main], rest };
}

/** Puts apart the third of the sentences that has most of the slow pairs, in the same order. */
export function densest({ slow }: Reader, items: readonly string[]): Pool {
  if (slow.length === 0) return { main: [], rest: items };
  const density = densityOf(slow);
  const all = items.map(density).toSorted((a, b) => b - a);
  const least = all[Math.floor(all.length / 3)] ?? 0;
  const isDense = (item: string) => density(item) > 0 && density(item) >= least;
  return { main: items.filter(isDense), rest: items.filter((item) => !isDense(item)) };
}

/** Slow pairs come often, and never fill the text: a few words would come back in every line. */
export const slowShare = ({ main, rest }: Pool) =>
  rest.length > 0 ? Math.min(0.45, main.length / 40) : 1;

/** Words without an end. Of a long list the most frequent come more often, or `all` have a turn. */
export function wordsOutOf(dice: Dice, pool: Pool, all = false): Generator<Item> {
  const share = slowShare(pool);
  const slow = [share, forever(dice, pool.main)] as const;
  if (all) return braid(dice, slow, [1 - share, chain(pool.rest, forever(dice, pool.rest))]);
  const often = pool.rest.slice(0, 80);
  return braid(
    dice,
    slow,
    [(1 - share) / 2, forever(dice, often)],
    [(1 - share) / 2, forever(dice, pool.rest)],
  );
}

/** Each phrase once, then those that say the same with other numbers, in the order they had. */
export function eachFormOnce(phrases: readonly string[]): string[] {
  const times = new Map<string, number>();
  const turns = phrases.map((phrase) => {
    const form = phrase.replaceAll(/\d+/gu, "0");
    const turn = times.get(form) ?? 0;
    times.set(form, turn + 1);
    return [turn, phrase] as const;
  });
  return turns.toSorted(([a], [b]) => a - b).map(([, phrase]) => phrase);
}

export const averageOf = (texts: readonly string[]) =>
  texts.reduce((sum, { length }) => sum + length + 1, 0) / Math.max(texts.length, 1);

/** Every sentence once: the `first` ones in any order, then the others as they come. */
export function sentencesOutOf(
  dice: Dice,
  reader: Reader,
  items: readonly string[],
  first: number,
): Generator<Item> {
  const inOrder = (all: readonly string[]) =>
    chain(once(dice, all.slice(0, first)), all.slice(first));
  // Phrases with numbers are few: the ones with a slow pair would come back in every line.
  const pool = isNumbers(reader.unit) ? { main: [], rest: items } : densest(reader, items);
  const share = pool.main.length > first ? 0.75 : slowShare(pool);
  return braid(dice, [share, inOrder(pool.main)], [1 - share, inOrder(pool.rest)]);
}

/**
 * A list from where a stop starts in it, `apart` items after the stop before it that `takes` from
 * the same list. Every time that it is typed it goes on from there, and meets all the others
 * before one comes back: then they are in another order.
 */
export function startingIn<One>(
  { unit, stop, seed }: Kitchen,
  items: readonly One[],
  apart: number,
  takes: ReadonlySet<StopKind>,
): One[] {
  if (items.length < 2) return [...items];
  // A challenge has a third of the list for itself.
  const sharing = unit.stops.filter(
    ({ kind }) =>
      kind === stop.kind || (takes.has(kind) && kind !== "challenge" && stop.kind !== "challenge"),
  );
  const place = Math.max(
    0,
    sharing.findIndex(({ id }) => id === stop.id),
  );
  const start = (place + seed * Math.max(sharing.length, 1)) * apart;
  const round = Math.floor(start / items.length);
  const inRound = (at: number) => (at === 0 ? items : shuffled(diceOf(`${unit.id} ${at}`), items));
  const left = new Set(inRound(round).slice(start % items.length));
  return [...left, ...inRound(round + 1).filter((item) => !left.has(item))];
}

export const isNumbers = (unit?: Unit) => unit?.source?.startsWith("digits:") ?? false;

/** Without full stops a sentence has to end with its line, or nobody sees where it ends. */
export const standsAlone = (text: string) => CLOSED.test(text) || wrap(text.split(" ")).fits;
