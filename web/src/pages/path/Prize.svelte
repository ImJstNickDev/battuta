<script lang="ts">
  import Upright from "../../look/Upright.svelte";
  import { fitsBelow, fitted, type Prize } from "./items";

  interface Props {
    prize: Prize;
    /** The part of its box that is in sight, in pixels. */
    width: number;
    height: number;
    /** The largest size of the name, in design pixels. */
    size: number;
    /** The same in pixels, more or less: a larger name needs no more lines. */
    enough: number;
  }

  const { prize, width, height, size, enough }: Props = $props();

  /** What is left beside the name, and below it, where the hint stands. */
  const name = $derived(fitted(prize.name, width - Math.max(28, 0.25 * width), 0.7 * height, enough));
</script>

<!-- What stands at the end of the row: it is read whole, or it waits until its step is in sight. -->
<div class:cut={width < 128}>
  <p class="name" style:font-size="max(1rem, min({size} * var(--d), {name.size}px / (1 + 1.8 * var(--spaced))))">
    {#each name.lines as line, index (index)}{index > 0 ? " " : ""}<span><Upright text={line} /></span>{/each}
  </p>
  <p class:cut={!fitsBelow(prize.hint, name, width - 28)}><Upright text={prize.hint} /></p>
</div>

<style>
  div {
    position: absolute;
    top: 0;
    left: 0;
    display: grid;
    gap: calc(4 * var(--d)) 0;
    width: max-content;
    padding: calc(14 * var(--d)) 0 0 max(1rem, calc(24 * var(--d)));
    font-size: max(1rem, calc(19 * var(--d)));
    line-height: 1.25;
  }

  .cut {
    opacity: 0;
  }

  .name {
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
    white-space: nowrap;
  }

  span {
    display: block;
  }
</style>
