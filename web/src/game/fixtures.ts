/** Facts for the tests of the game: only what its rules read is worth writing down. */
import type { Event, Exam, Run } from "../model";

/** What the rules read of a run. The rest is the same for all. */
export interface Typed {
  readonly day: string;
  readonly place: string;
  readonly typed: number;
  readonly right: number;
  readonly time: number;
}

export interface Bought {
  readonly day: string;
  readonly item: string;
  readonly price: number;
}

export const typedOn = (day: string, place = "stop:it.fj.1", right = 100): Typed => ({
  day,
  place,
  typed: 100,
  right,
  time: 60_000,
});

export const boughtOn = (day: string, item = "pause", price = 1500): Bought => ({
  day,
  item,
  price,
});

export const runOf = ({ day, place, typed, right, time }: Typed, index = 0): Run => ({
  id: `run-${index}`,
  at: Date.parse(day) + index,
  day,
  place,
  language: "it",
  layout: "it",
  lines: [],
  glue: " ",
  manner: "stop",
  score: { version: 1, typed, right, kept: typed, time },
  grain: 0.1,
});

export const eventOf = ({ day, item, price }: Bought, index = 0): Event => ({
  id: `event-${index}`,
  at: Date.parse(day) + index,
  day,
  kind: "buy",
  data: { item, price },
});

/** `speed` in words a minute, as the ranks are written. */
export const examOn = (day: string, speed: number, more: Partial<Exam> = {}): Exam => ({
  id: `${day}-${speed}`,
  at: Date.parse(day),
  day,
  language: "it",
  layout: "it",
  speed: speed * 5,
  accuracy: 97,
  passage: false,
  ...more,
});

/** Chance that comes back the same: numbers from 0 to 1. */
export function chance(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d_2b_79_f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export const shuffled = <T>(list: readonly T[], next: () => number): T[] =>
  list
    .map((one) => ({ one, order: next() }))
    .toSorted((a, b) => a.order - b.order)
    .map(({ one }) => one);
