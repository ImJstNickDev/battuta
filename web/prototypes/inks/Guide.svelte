<script lang="ts">
  import { directions, REST_KEY } from "../data/keyboard";
  import type { Learner } from "../data/learner";
  import Keys from "./Keys.svelte";

  interface Props {
    learner: Learner;
    /** The character to look for, or nothing when no help is needed. */
    needed: string | undefined;
    /** Letters that this page introduces: with any of them, the guide never leaves. */
    fresh: ReadonlySet<string>;
    /** One more thing to say, below the directions. */
    note: string;
  }

  const { learner, needed, fresh, note }: Props = $props();

  const printed = $derived(new Set([...learner.letters.keys(), ...fresh]));
  const faint = new Set(REST_KEY);
</script>

<div class="guide" class:shown={fresh.size > 0 || needed !== undefined}>
  <div class="words" aria-live="polite">
    <p>
      {#if needed !== undefined}<strong>{needed === " " ? "spazio" : needed}</strong>{directions(needed)}{/if}
    </p>
    <p class="note">{note}</p>
  </div>
  <div class="drawing">
    <Keys marked={needed === undefined ? [] : [needed]} {printed} {faint} />
  </div>
</div>

<style>
  .guide {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    align-content: center;
    min-height: 0;
    padding: clamp(0.25rem, 2svh, 1.25rem) 0 1rem;
    visibility: hidden;
  }

  .shown {
    visibility: visible;
  }

  /* As high with no words as with both lines: nothing moves around the text. */
  .words {
    min-height: 3.75rem;
  }

  strong {
    margin-right: 0.75rem;
    font-size: 1.5rem;
    font-weight: 600;
    line-height: 1;
  }

  .note {
    color: var(--soft);
  }

  .drawing {
    min-height: 0;
    /* The height that the page leaves decides whether the drawing can be read. */
    container-type: size;
  }

  .drawing :global(svg) {
    width: 100%;
    height: 100%;
    max-height: 21rem;
  }

  @container (height < 6rem) {
    .drawing :global(svg) {
      display: none;
    }
  }

  /* The names of the fingers would be too small: the words above say them as well. */
  @container (height < 11.5rem) or (width < 48rem) {
    .drawing :global(text) {
      display: none;
    }
  }

  @media (max-width: 780px) {
    .words {
      min-height: 6.5rem;
    }
  }
</style>
