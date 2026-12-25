<script lang="ts">
  import type { Snippet } from "svelte";
  import params from "../../../../shared/params.json";
  import Emblem from "../../look/Emblem.svelte";
  import Stairs from "../../look/Stairs.svelte";
  import Upright from "../../look/Upright.svelte";
  import type { Exam } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { inWords } from "./speeds";

  interface Props {
    /** The tests of the season so far: fewer than three. */
    exams: readonly Exam[];
    /** One of them has just been done. */
    moved?: boolean;
    children: Snippet;
  }

  const { exams, moved = false, children }: Props = $props();
  const { exam, ranks } = params;
</script>

<!-- The first three tests of a season are steps too. At the top there is the rank. -->
<Stairs
  count={exam.placement + 1}
  here={exams.length}
  from={moved ? exams.length - 1 : undefined}
  behindFirst={false}
  need={280}
  tail={250}
  widest={250}
>
  {#snippet step(index, state)}
    {@const done = exams[index]}
    {#if state === "now"}<div class="strike">{@render children()}</div>
    {:else if index === exam.placement}
      <div class="other">
        <p class="name"><Upright text={m.ranks_yours()} /></p>
        <p><Upright text={m.ranks_yours_more()} /></p>
      </div>
      <div class="all">
        {#each ranks as { id, speeds }, rank (id)}<span><Emblem standing={{ rank, division: speeds.length - 1 }} size={84} /></span>{/each}
      </div>
    {:else}
      <div class="other">
        <p class="name"><Upright text={m.ranks_test({ number: index + 1 })} /></p>
        {#if done}<p><Upright text={inWords(done.speed, app.settings.unit)} /></p>{/if}
      </div>
    {/if}
  {/snippet}
</Stairs>

<style>
  .other {
    padding: calc(14 * var(--d)) calc(8 * var(--d)) 0 max(0.875rem, calc(20 * var(--d)));
    font-size: max(1rem, calc(20 * var(--d)));
    line-height: 1.25;
  }

  .name {
    margin-bottom: calc(4 * var(--d));
    font-size: max(1.25rem, calc(30 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }

  .all {
    display: grid;
    grid-template-columns: repeat(4, max-content);
    gap: calc(16 * var(--d)) calc(14 * var(--d));
    margin: calc(18 * var(--d)) 0 0 max(0.875rem, calc(20 * var(--d)));
  }

  .all span {
    transform: skewX(calc(-1 * var(--lean)));
  }
</style>
