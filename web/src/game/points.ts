/** Points and level. Only typing gives points, and they never go down. */
import params from "../../../shared/params.json";
import type { Event, Run, Score } from "../model";
import { pausesPaid } from "./streak";
import type { Level, Wallet } from "./types";

const LIMIT = params.points.minutesADay * 60_000;
const { base, last, names } = params.level;

/**
 * One for every letter right at the first strike, up to sixty minutes of typing a day.
 *
 * In a longer day the best sixty minutes count, whatever their order: if the first ones counted, a
 * run that arrives late from another device could take points away.
 */
export function earnedOf(runs: readonly Run[]): number {
  const days = new Map<string, Score[]>();
  for (const { day, score } of runs) {
    if (score.right === 0) continue;
    const scores = days.get(day);
    if (scores) scores.push(score);
    else days.set(day, [score]);
  }
  let earned = 0;
  for (const scores of days.values()) earned += bestOf(scores);
  return earned;
}

/** Whether a day has all the minutes that can give points. */
export const isFull = (runs: readonly Run[], day: string): boolean =>
  runs.reduce((time, run) => (run.day === day ? time + run.score.time : time), 0) >= LIMIT;

function bestOf(scores: Score[]): number {
  let points = 0;
  let left = LIMIT;
  // Products instead of quotients: whole numbers compare in the same way everywhere.
  for (const { right, time } of scores.toSorted((a, b) => b.right * a.time - a.right * b.time)) {
    if (time > left) return points + Math.floor((right * left) / time);
    points += right;
    left -= time;
  }
  return points;
}

const pointsFor = (level: number) => base * level * level;
const nameOf = (level: number) => String(names.findLast(([from]) => Number(from) <= level)?.[1]);

export function levelOf(points: number): Level {
  const number = Math.min(last, Math.floor(Math.sqrt(points / base)));
  const name = nameOf(number);
  if (number === last) return { number, name, missing: 0, share: 1 };
  const [from, to] = [pointsFor(number), pointsFor(number + 1)];
  const opens = nameOf(number + 1);
  return {
    number,
    name,
    missing: to - points,
    share: (points - from) / (to - from),
    ...(opens !== name && { opens }),
  };
}

/** `won` are the things that no points can buy. */
export function walletOf(
  runs: readonly Run[],
  events: readonly Event[],
  won: ReadonlySet<string>,
): Wallet {
  // Two devices can buy the same thing while they are apart: it is paid once, at the lower price.
  const paid = new Map<string, number>();
  for (const event of events) {
    if (event.kind !== "buy" || event.data.item === "pause") continue;
    const { item, price } = event.data;
    paid.set(item, Math.min(price, paid.get(item) ?? price));
  }
  const earned = earnedOf(runs);
  let spent = pausesPaid(runs, events);
  for (const price of paid.values()) spent += price;
  return {
    earned,
    spent,
    balance: Math.max(0, earned - spent),
    owned: new Set([...won, ...paid.keys()]),
  };
}
