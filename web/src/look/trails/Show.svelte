<script lang="ts">
  import type { Snippet } from "svelte";
  import Pieces from "../scene/Pieces.svelte";
  import { calm, type Point } from "../stairs";
  import type { Trail } from "./trail";

  interface Props {
    trail: Trail | undefined;
    /** The jumps of the ball, one after the other: where it touches after a share of each. */
    jumps: readonly ((share: number) => Point)[];
    /** Jumps done, as a number that grows. A trail needs one more after the last, to go away. */
    now: number;
    d: number;
    /** Who jumps, when it is not the ball. */
    self?: Snippet;
    /** How tall that is, in design pixels. */
    tall?: number;
  }

  const { trail, jumps, now, d, self, tall }: Props = $props();

  /** What does not move can be seen for a moment, where the ball has arrived, then it goes. */
  const STILL = 1500;
  let still = $state(calm());
  $effect(() => {
    if (!still) return;
    const gone = setTimeout(() => (still = false), STILL);
    return () => clearTimeout(gone);
  });

  const momentOf = (index: number) => {
    if (!still) return now - index;
    return index === jumps.length - 1 && now > index ? (trail?.best ?? 1) : 0;
  };

  const inUnits = (at: (share: number) => Point) => (share: number): Point => {
    const [x, y] = at(share);
    return [x / d, y / d];
  };
</script>

<!-- A layer of its own: put it before the steps, and what falls goes behind them. -->
<div>
  {#each jumps as at, index (index)}
    {@const moment = momentOf(index)}
    {#if moment > 0 && moment < 2}
      <Pieces pieces={trail?.draw?.(moment, inUnits(at), tall) ?? []} {d} {self} />
    {/if}
  {/each}
</div>

<style>
  div {
    position: absolute;
    bottom: 0;
    left: 0;
    isolation: isolate;
  }
</style>
