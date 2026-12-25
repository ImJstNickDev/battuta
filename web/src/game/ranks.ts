/** How fast somebody writes: ranks, divisions, seasons. They come only from official tests. */
import type { Exam } from "../model";
import type { RankState, Standing } from "./types";

/** All the places among the ranks, from the lowest. */
export const STANDINGS: readonly Standing[] = [];

/** Words a minute that a place asks for. */
export function speedOf(standing: Standing): number {
  throw new Error(`not written yet: ${standing.rank}`);
}

/** `Largo 1`, `Largo 2`, `Largo 3`, then `Adagio 1`. The last rank has no divisions. */
export function nameOf(standing: Standing): string {
  throw new Error(`not written yet: ${standing.rank}`);
}

export function rankOf(
  exams: readonly Exam[],
  language: string,
  layout: string,
  today: string,
): RankState {
  throw new Error(`not written yet: ${exams.length} ${language} ${layout} ${today}`);
}
