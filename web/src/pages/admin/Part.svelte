<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    title: string;
    help?: string;
    children?: Snippet;
  }

  const { title, help = "", children }: Props = $props();
</script>

<section>
  <h2>{title}</h2>
  {#if help}<p>{help}</p>{/if}
  {@render children?.()}
</section>

<style>
  section {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.5rem;
  }

  h2 {
    font-size: max(1.75rem, calc(34 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }

  p {
    max-width: 46rem;
  }
</style>
