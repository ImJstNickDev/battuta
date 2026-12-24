/** The parts of an average minute, and where to write their names. */
import type { Report } from "./run";

export const PARTS = [
  ["flowing", "scrittura fluida"],
  ["slow", "coppie lente"],
  ["pauses", "pause"],
  ["corrections", "correzioni"],
] as const;

/**
 * Left edge of each label: where its part starts, unless it would run into a
 * neighbour or out of the page.
 */
export function placeLabels(
  minute: Report["minute"],
  width: number,
  labels: readonly number[],
): number[] {
  const gap = width < 640 ? 10 : 20;
  let start = 0;
  const left = PARTS.map(([part]) => {
    const own = start;
    start += (minute[part] / 60) * width;
    return own;
  });
  for (let index = 1; index < left.length; index++) {
    const end = (left[index - 1] ?? 0) + (labels[index - 1] ?? 0);
    left[index] = Math.max(left[index] ?? 0, end + gap);
  }
  let end = width;
  for (let index = left.length - 1; index >= 0; index--) {
    left[index] = Math.max(0, Math.min(left[index] ?? 0, end - (labels[index] ?? 0)));
    end = (left[index] ?? 0) - gap;
  }
  return left;
}
