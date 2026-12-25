<script lang="ts">
  import type { Snippet } from "svelte";
  import Stairs from "../../look/Stairs.svelte";
  import Upright from "../../look/Upright.svelte";
  import { type Run, speedOf } from "../../model";
  import { m } from "../../paraglide/messages";
  import { inUnit, unitName } from "./say";

  interface Props {
    /** Those that count so far, and how many are still to come. */
    runs: readonly Run[];
    needed: number;
    /** Other things follow on the page: without them the steps fill it. */
    among: boolean;
    /** What is on the white step. */
    children: Snippet;
  }

  const { runs, needed, among, children }: Props = $props();
  const count = $derived(runs.length + needed);
</script>

<!-- Before there is a speed, the exercises that it needs are the steps. At the top there it is. -->
<div class="room" class:among>
  <Stairs count={count + 1} here={runs.length} tempo={60} behindFirst={false} need={230} tail={250} widest={250}>
    {#snippet step(index, state)}
      {@const run = runs[index]}
      {#if state === "now"}<div class="strike">{@render children()}</div>
      {:else}
        <div class="other">
          {#if run}
            <p><Upright text={String(inUnit(speedOf(run.score)))} /></p>
            <small><Upright text={unitName()} /></small>
          {:else}<p><Upright text={index === count ? m.me_first_speed() : m.me_first_exercise({ number: index + 1 })} /></p>{/if}
        </div>
      {/if}
    {/snippet}
  </Stairs>
</div>

<style>
  .room {
    height: max(24rem, calc(var(--height) - 10.5rem - 130 * var(--d)));
  }

  .among {
    margin: 0 calc(-1 * var(--margin));
  }

  /* At the foot, with one line above it or two. */
  .room :global(.strike > button) {
    grid-row: 3;
  }

  .other {
    padding: calc(14 * var(--d)) calc(8 * var(--d)) 0 max(0.875rem, calc(20 * var(--d)));
    line-height: 1.2;
  }

  p {
    font-size: max(1.125rem, calc(30 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }

  small {
    font-size: max(1rem, calc(20 * var(--d)));
  }

  /* The next exercise is half in the window of a phone, its name whole. */
  @media (max-width: 480px) {
    .other {
      padding-left: 0.625rem;
    }

    p {
      font-size: 1rem;
    }
  }
</style>
