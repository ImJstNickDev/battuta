<script lang="ts">
  import { type Curve, turn, write } from "./hands";

  /** The finger that it stands on. */
  const { curve }: { curve: Curve } = $props();
</script>

<svelte:options namespace="svg" />

<!-- It holds the letter of the key. -->
<path
  transform="translate({write(curve[3])}) rotate({turn(curve)})"
  d="M-18 11V-3C-18-15-10-21 0-21S18-15 18-3V11Q18 19 10 19H-10Q-18 19-18 11z"
/>

<style>
  path {
    fill: var(--nail, color-mix(in oklab, var(--hand), var(--ground) 70%));
    stroke: none;
  }
</style>
