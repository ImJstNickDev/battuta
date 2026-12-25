<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    title: string;
    help?: string;
    children?: Snippet;
  }

  const { title, help = "", children }: Props = $props();
</script>

<!-- One of the questions of the settings: it looks like the label of a `Choice`. -->
<div class="part">
  <h2>{title}</h2>
  {#if help}<p>{help}</p>{/if}
  {#if children}<div class="answer">{@render children()}</div>{/if}
</div>

<style>
  h2 {
    font-size: var(--label, 1.5rem);
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
    overflow-wrap: break-word;
  }

  p {
    max-width: 46rem;
    margin-top: 0.25rem;
  }

  .answer {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 1rem;
    margin-top: 0.75rem;
  }

  /* Nothing has happened yet: it takes no room, and neither do the gaps around it. */
  .answer :global(:is([role="status"], [role="alert"]):empty) {
    position: absolute;
  }

  .answer :global(form) {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 1.25rem;
  }

  /* Only the words are to press, not the whole line. */
  .answer > :global(.link),
  .answer :global(form > .link) {
    justify-self: start;
  }
</style>
