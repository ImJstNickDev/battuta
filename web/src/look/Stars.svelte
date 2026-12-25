<script lang="ts">
  interface Props {
    /** Outside a leaning box, give `--lean: 0deg` to what is around them. */
    won: number;
    all?: number;
    /** What it says to who listens, such as "2 stars out of 3". */
    label: string;
  }

  const { won, all = 3, label }: Props = $props();
</script>

<span class="stars" role="img" aria-label={label}>
  {#each { length: all } as _, index (index)}<i class:won={index < won}></i>{/each}
</span>

<style>
  .stars {
    display: inline-flex;
    gap: 0.2em;
  }

  /* They stand up, like the words. */
  i {
    width: 1.1em;
    height: 1.1em;
    background: var(--missing, var(--later));
    transform: skewX(calc(-1 * var(--lean, 0deg)));
    clip-path: polygon(
      50% 0,
      64% 32%,
      98% 35%,
      72% 58%,
      80% 92%,
      50% 74%,
      20% 92%,
      28% 58%,
      2% 35%,
      36% 32%
    );
  }

  /* Pale is not enough there. */
  @media (forced-colors: active) {
    i {
      background: color-mix(in srgb, Canvas, CanvasText 45%);
    }
  }

  .won {
    background: currentcolor;
  }
</style>
