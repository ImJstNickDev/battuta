import type { Spot } from "./place";

let last: Spot | undefined;

/** Keeps where the ball stands now, and gives back where it stood when the path was last seen. */
export function stand(now: Spot): Spot | undefined {
  const before = last;
  last = now;
  return before;
}
