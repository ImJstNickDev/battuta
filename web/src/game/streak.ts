/** Days in a row, the pauses that save them, and the long exercise that repairs one. */
import type { Event, Run } from "../model";
import type { Streak } from "./types";

export function streakOf(runs: readonly Run[], events: readonly Event[], today: string): Streak {
  throw new Error(`not written yet: ${runs.length} ${events.length} ${today}`);
}
