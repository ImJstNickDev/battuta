/** Points and level. Only typing gives points, and they never go down. */
import type { Event, Run } from "../model";
import type { Level, Wallet } from "./types";

/** One for every letter right at the first strike, up to sixty minutes of typing a day. */
export function earnedOf(runs: readonly Run[]): number {
  throw new Error(`not written yet: ${runs.length}`);
}

export function levelOf(points: number): Level {
  throw new Error(`not written yet: ${points}`);
}

/** `won` are the things that no points can buy. */
export function walletOf(
  runs: readonly Run[],
  events: readonly Event[],
  won: ReadonlySet<string>,
): Wallet {
  throw new Error(`not written yet: ${runs.length} ${events.length} ${won.size}`);
}
