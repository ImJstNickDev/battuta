/** The trails, each in a file of its own: only who wears one downloads it. */
import { jumping } from "../scene/jump";
import Show from "./Show.svelte";
import type { Trail } from "./trail";

const TRAILS = import.meta.glob<Trail>(["./*.ts", "!./index.ts", "!./trail.ts"], {
  import: "default",
});

/** By the id of the shop, such as `trail.echo`. */
export const trailOf = async (look: string): Promise<Trail | undefined> =>
  TRAILS[`./${look.replace("trail.", "")}.ts`]?.();

/** What is worn: how it jumps, and the component that draws the rest. */
export async function wearingOf(look: string) {
  const trail = await trailOf(look);
  return { ...jumping(trail?.jump), trail, Show };
}
