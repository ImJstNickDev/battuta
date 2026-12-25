import type { RunRecord } from "../../api/generated/RunRecord";
import type { Run } from "../../model";
import { app } from "../../state/app.svelte";

/** A run as the server judges it: with its keys, which the old runs of a page do not carry. */
export async function recordOf(run: Run): Promise<RunRecord | undefined> {
  const whole = run.keys ? run : await app.withKeys(run);
  return whole && { ...whole, lines: [...whole.lines] };
}
