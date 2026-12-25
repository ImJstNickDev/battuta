<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    title: string;
    id?: string;
    /** Steps in the row. */
    count: number;
    /** How many fill a wide window, and the least width of one in the others, in rems. */
    across: number;
    least: number;
    /** Lines of text in the first step of a wide window: its top corner stands at the margin of the page. */
    lines?: number;
    /** The one where the ball stands: it needs its room. */
    here?: number;
    /** Beside the title. */
    links?: Snippet;
    /** A `.block`, which is `done`, `now` or still to come. */
    step: Snippet<[index: number]>;
  }

  const { title, id, count, across, least, lines = 2, here = -1, links, step }: Props = $props();
</script>

<!-- A row of low steps with its name above it: a small path. -->
<section class:here={here >= 0} style:--here={here} style:--count={count} style:--across={across} style:--least="{least}rem" style:--lines={lines}>
  <div class="name">
    <h2 {id}>{title}</h2>
    {@render links?.()}
  </div>
  <ol>
    {#each { length: count } as _, index (index)}<li style:--at={index}>{@render step(index)}</li>{/each}
  </ol>
</section>

<style>
  section {
    --up: calc(8 * var(--d));
    --low: 4.25em;

    font-size: max(1rem, calc(17.5 * var(--d)));
  }

  .name {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.5rem;
    align-items: baseline;
  }

  h2 {
    font-size: max(1.5rem, calc(30 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }

  ol {
    display: grid;
    grid-template-columns: repeat(
      auto-fill,
      minmax(max(var(--least), calc((100% - (var(--across) - 1) * 4px) / var(--across))), 1fr)
    );
    gap: 4px;
    margin-top: 0.625rem;
    /* The corners that lean out. */
    padding-right: calc(var(--low) * 5 / 12);
  }

  li {
    position: relative;
    display: grid;
  }

  li :global(.block) {
    display: grid;
    gap: 0.2em;
    align-content: start;
    min-height: var(--low);
    padding: 0.6em min(0.7em, 5%) 0.6em 0.7em;
    background: var(--later);
    letter-spacing: -0.01em;
    line-height: 1.15;
    text-decoration: none;
    transform: skewX(var(--lean));
    transform-origin: 0 0;
  }

  li :global(:is(a, button).block:hover) {
    background: color-mix(in oklab, var(--later), var(--ink) 14%);
  }

  li :global(.block.done) {
    background: var(--done);
    color: var(--on-done);
  }

  li :global(:is(a, button).done:hover) {
    background: color-mix(in oklab, var(--done), var(--on-done) 16%);
  }

  li :global(.block.now),
  li :global(.block.now:hover) {
    background: var(--strike);
    color: var(--on-strike);
  }

  li :global(b) {
    font-weight: 700;
  }

  /* The longest text says how tall they are. They go up, and the name has its place over the low ones. */
  @media (min-width: 1101px) {
    section {
      --low: calc(1.95em + 1.15em * var(--lines));
    }

    ol {
      --least: 0rem;

      padding: 0 0 0 calc(var(--low) * 5 / 12);
    }

    /* The steps of a row have the same foot, and not the same height. */
    li :global(.block) {
      transform-origin: 0 100%;
    }

    li {
      margin-top: calc(var(--up) * (var(--count) - 1 - var(--at)));
    }

    .here ol {
      margin-top: max(0.625rem, calc(3em - var(--up) * (var(--count) - 1 - var(--here))));
    }

    section:not(.here) ol {
      margin-top: calc(0.625rem - max(0px, min(2rem, var(--up) * (var(--count) - 5))));
    }
  }
</style>
