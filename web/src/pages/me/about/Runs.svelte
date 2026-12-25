<script lang="ts">
  import type { Course } from "../../../learn/types";
  import Rows from "../../../look/Rows.svelte";
  import TextButton from "../../../look/TextButton.svelte";
  import { accuracyOf, type Run, speedOf } from "../../../model";
  import { m } from "../../../paraglide/messages";
  import { placeName } from "../places";
  import { agoDay, speedWords, timeOf } from "../say";

  interface Props {
    runs: readonly Run[];
    course: Course | undefined;
    /** Older runs have lost their keys. */
    erased: number;
  }

  const { runs, course, erased }: Props = $props();

  const SOME = 25;
  let shown = $state(SOME);
  const latest = $derived(runs.toSorted((one, two) => two.at - one.at));
  const days = $derived([...Map.groupBy(latest.slice(0, shown), ({ day }) => day)]);
</script>

{#each days as [day, some] (day)}
  <section>
    <h2>{agoDay(day)}</h2>
    <Rows label={agoDay(day)} items={some} key={({ id }) => id}>
      {#snippet row(run)}
        <h3>{speedWords(speedOf(run.score))}</h3>
        <p>{m.me_right({ right: accuracyOf(run.score) })}. {placeName(run, course)}, {timeOf(run.at)}.</p>
      {/snippet}
      {#snippet action(run)}
        {#if run.at >= erased && run.lines.length > 0}
          <TextButton
            label={m.me_replay()}
            about="{placeName(run, course)}, {timeOf(run.at)}"
            href="/me/{run.id}"
          />
        {/if}
      {/snippet}
    </Rows>
  </section>
{/each}
{#if shown < latest.length}
  <div><TextButton label={m.me_runs_more()} onpress={() => (shown += SOME)} /></div>
{/if}

<style>
  h2 {
    margin-bottom: 0.25rem;
    font-size: 1.25rem;
    font-weight: 500;
  }

  h2::first-letter {
    text-transform: uppercase;
  }

  h3 {
    margin: 0;
  }
</style>
