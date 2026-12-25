/** Where a stop stands: on the path that everybody has in common, or on a branch. */
import { branchPathOf, pathOf } from "../../learn/path";
import type { Course, PathState, Unit } from "../../learn/types";
import { app } from "../../state/app.svelte";

/** The way of a unit, as it is now. Nothing while its branch is still closed. */
export function wayOf(course: Course, { group }: Unit): PathState | undefined {
  const { runs, events } = app;
  const path = course === app.course ? app.path : pathOf(course, runs, events);
  const branch = course.branches.find(({ id }) => id === group);
  if (!branch) return path;
  return path?.finished ? branchPathOf(course, branch, runs, events) : undefined;
}
