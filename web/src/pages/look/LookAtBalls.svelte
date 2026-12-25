<script lang="ts">
  import { ITEMS } from "../../game/shop";
  import Ball from "../../look/Ball.svelte";
  import Disc from "../../look/Disc.svelte";
  import Metronome from "../../look/Metronome.svelte";

  /** Only in development: every ball and metronome, at the sizes that the pages use, on
   * every ground. */
  const GROUNDS = ["sky", "pink", "mint", "lilac", "lime", "sun"];
  const looksFor = (slot: string) => ["plain", ...ITEMS.filter((item) => item.slot === slot).map(({ id }) => id)];
  const balls = looksFor("ball");
  const metronomes = looksFor("metronome");

  /** Waits, jumps and lands with its points, as at the end of a stop. */
  let grown = $state(false);
</script>

<main>
  <p>
    <label><input type="checkbox" bind:checked={grown} /> With the points</label>
  </p>
  {#each GROUNDS as ground (ground)}
    <div class="battuta {ground}">
      {#each balls as look, index (look)}
        <figure>
          <div class="small"><Disc {look} size="24px" /> <Disc {look} size="60px" /></div>
          <div class="place">
            <Ball x={0} y={0} {look} {grown} tempo={grown ? 0 : 92} points={[62, 318, 1248][index % 3] ?? 0} unit="punti" />
          </div>
          <figcaption>{look}</figcaption>
        </figure>
      {/each}
      {#each metronomes as look (look)}
        <figure>
          <div class="pair">
            <div style:--tall="150px"><Metronome {look} tempo={92} beating /></div>
            <div style:--tall="56px"><Metronome {look} tempo={92} /></div>
          </div>
          <figcaption>{look}</figcaption>
        </figure>
      {/each}
    </div>
  {/each}
</main>

<style>
  .battuta {
    --d: 1px;

    display: flex;
    flex-wrap: wrap;
    gap: 2rem 3rem;
    padding: 2rem;
    font-size: 1rem;
  }

  figure {
    width: 11rem;
    margin: 0;
  }

  .small {
    display: flex;
    gap: 1.5rem;
    align-items: center;
    padding-left: 1rem;
  }

  .pair {
    display: flex;
    gap: 1.5rem;
    align-items: end;
    height: 12rem;
  }

  .place {
    position: relative;
    height: 12rem;
    margin-left: 5.5rem;
  }
</style>
