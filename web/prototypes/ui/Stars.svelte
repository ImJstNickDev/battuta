<script lang="ts">
  const { won, all = 3 }: { won: number; all?: number } = $props();

  const label = $derived(
    all === 1 ? `stella ${won ? "presa" : "mancata"}` : `${won} ${won === 1 ? "stella" : "stelle"} su ${all}`,
  );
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

  .won {
    background: currentcolor;
  }
</style>
