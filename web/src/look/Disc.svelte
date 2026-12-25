<script lang="ts">
  import { worn } from "./worn.svelte";

  interface Props {
    /** Another look than the one that is worn. */
    look?: string | undefined;
    /** As wide as its box, unless this says how wide. */
    size?: string;
  }

  const { look = worn.ball, size = "100%" }: Props = $props();
</script>

<!-- A ball that stays still. Every look is a file of its own: only who sees it downloads it. Drawn
     with `use`, it takes the colours of the page, light or dark. -->
<svg viewBox="-50 -50 100 100" style:width={size} aria-hidden="true">
  {#if look === "plain"}<circle r="50" />{:else}<use href="/looks/{look}.svg#look" />{/if}
</svg>

<style>
  svg {
    display: block;
    aspect-ratio: 1;
    /* A ring and a stalk stick out. */
    overflow: visible;
    fill: var(--you);
  }
</style>
