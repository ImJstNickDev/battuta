<script lang="ts">
  import type { Rhythm } from "../../../metrics/totals";
  import { m } from "../../../paraglide/messages";
  import { count } from "../say";
  import Strip from "../Strip.svelte";

  const { rhythm }: { rhythm: Rhythm } = $props();
  const overlap = $derived(Math.round(100 * (rhythm.overlap ?? 0)));
</script>

<!-- As long as the time that each takes. -->
<ul>
  <li><i style:--share={1 / rhythm.spread}></i>{m.me_rhythm_usual()}</li>
  <li>
    <i style:--share={1}></i>{m.me_rhythm_slow({ times: count(rhythm.spread, 1) })}
  </li>
</ul>

<section>
  <h2>{m.me_rhythm_down({ count: Math.round(rhythm.down) })}</h2>
  <p>{m.me_rhythm_down_more()}</p>
</section>

{#if rhythm.overlap !== undefined}
  <section>
    <h2>{m.me_rhythm_overlap({ count: overlap })}</h2>
    <p>{m.me_rhythm_overlap_more()}</p>
    {#if overlap > 0}
      <Strip
        label={m.me_rhythm_overlap({ count: overlap })}
        items={[
          { key: "over", value: overlap, on: true, name: m.me_rhythm_tied() },
          { key: "one", value: 100 - overlap, name: m.me_rhythm_apart() },
        ]}
      />
    {/if}
  </section>
{/if}

<style>
  ul {
    display: grid;
    gap: 1rem;
    max-width: 60rem;
  }

  i {
    display: block;
    width: calc((100% - 1.5rem) * var(--share));
    height: 2.5rem;
    margin: 0 0 0.375rem 1.0625rem;
    background: var(--done);
    transform: skewX(var(--lean));
  }

  section {
    display: grid;
    gap: 0.75rem;
    max-width: 60rem;
  }

  h2 {
    font-size: 2rem;
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.1;
  }

  p {
    max-width: 44rem;
  }
</style>
