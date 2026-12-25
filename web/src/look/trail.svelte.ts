import { during, trace } from "./stairs";
import type { wearingOf } from "./trails/index";
import { worn } from "./worn.svelte";

type Found = Awaited<ReturnType<typeof wearingOf>>;
type Flight = Pick<Found, "during" | "trace"> & Partial<Found>;

const PLAIN: Flight = { during, trace };
let wearing = $state.raw(PLAIN);

/** How the ball jumps, and what it leaves behind. The plain jump while nothing is worn, or not here yet. */
export const flight = (): Flight => wearing;

async function wear(look: string): Promise<void> {
  const found = await (await import("./trails/index")).wearingOf(look);
  if (look === worn.trail) wearing = found;
}

$effect.root(() => {
  $effect(() => {
    wearing = PLAIN;
    if (worn.trail !== "plain") wear(worn.trail).catch(() => {});
  });
});
