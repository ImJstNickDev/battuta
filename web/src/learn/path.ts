/** Where somebody is on a path. Pure: the same facts always give the same path. */
import type { Event, Run } from "../model";
import type { Course, PathState, Stop, Unit } from "./types";

export function pathOf(course: Course, runs: readonly Run[], events: readonly Event[]): PathState {
  throw new Error(`not written yet: ${course.language} ${runs.length} ${events.length}`);
}

/** The speed that somebody has as a rule: letters a minute, the middle one of the latest runs. */
export function usualOf(runs: readonly Run[], language: string): number {
  throw new Error(`not written yet: ${runs.length} ${language}`);
}

/** One star each: for the end, for precision, for the usual speed (in the rain, for the words taken). */
export interface Marks {
  readonly end: boolean;
  readonly precise: boolean;
  readonly fast: boolean;
}

export function marksOf(run: Run, usual: number): Marks {
  throw new Error(`not written yet: ${run.id} ${usual}`);
}

/** Whether a run opens what its challenge promised. */
export function passes(run: Run, stop: Stop): boolean {
  throw new Error(`not written yet: ${run.id} ${stop.id}`);
}

/** The challenge that jumps over a unit, for whoever knows it already. */
export function skipOf(unit: Unit): Stop {
  throw new Error(`not written yet: ${unit.id}`);
}
