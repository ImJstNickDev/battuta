<script lang="ts">
  import Disc from "../../look/Disc.svelte";

  /** For whoever moves it, and measures it. */
  let { ball = $bindable() }: { ball?: HTMLElement | undefined } = $props();
</script>

<!-- The ball above the letter to type, `--ball` wide, with the look that is worn. -->
<i bind:this={ball}><Disc /></i>

<style>
  i {
    position: absolute;
    top: calc(-1 * var(--ball));
    left: calc(var(--ball) / -2);
    width: var(--ball);
    height: var(--ball);
    transform-origin: 50% 100%;
    transition: transform 90ms ease-out;
    will-change: transform;
  }

  @media (prefers-reduced-motion: reduce) {
    i {
      transition: none;
    }
  }
</style>
