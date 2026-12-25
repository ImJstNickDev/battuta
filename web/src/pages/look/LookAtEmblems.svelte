<script lang="ts">
  /**
   * Only in development: how every emblem is built, again and again, then all of them in three sizes
   * on the five grounds, on white, on petrol, and on the steps. `/look/emblems?ground=mint&colours=frost` shows one
   * ground, in another set of colours.
   */
  import { nameOf, STANDINGS } from "../../game/ranks";
  import { inColours } from "../../look/colours/sets";
  import Emblem from "../../look/Emblem.svelte";

  const asked = new URLSearchParams(location.search);
  const only = asked.get("ground");
  const set = asked.get("colours");
  const GROUNDS = only ? [only] : ["sky", "pink", "mint", "lilac", "lime"];
  const BEFORE = { rank: -1, division: 0 };

  let round = $state(0);
  $effect(() => {
    const again = setInterval(() => round++, 2400);
    return () => clearInterval(again);
  });
</script>

<svelte:head><title>Emblems - Battuta</title></svelte:head>

<main {@attach inColours(set ? `colours.${set}` : "plain")}>
  {#key round}
    <section class="battuta {GROUNDS[0]}" id="motion">
      <ul>
        {#each STANDINGS as standing, index (index)}
          <li><Emblem {standing} from={STANDINGS[index - 1] ?? BEFORE} size={130} /></li>
        {/each}
      </ul>
    </section>
  {/key}
  {#each GROUNDS as ground (ground)}
    <section class="battuta {ground}" id={ground}>
      {#each ["plain", "white", "petrol", "done", "later"] as on (on)}
        <div class={on}>
          {#each [28, 58, 210] as size (size)}
            <ul>
              {#each STANDINGS as standing (nameOf(standing))}
                <li><Emblem {standing} {size} label={nameOf(standing)} /></li>
              {/each}
            </ul>
          {/each}
        </div>
      {/each}
    </section>
  {/each}
</main>

<style>
  section {
    --d: 1px;

    padding: 1rem;
  }

  div {
    padding: 0.5rem 1rem;
  }

  ul {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 0.75rem;
    padding: 0.25rem 0;
  }

  /* What falls comes from above its own square. */
  #motion ul {
    gap: 3rem 1rem;
    padding-top: 2.5rem;
  }

  .white {
    background: var(--strike);
  }

  .petrol {
    background: var(--you);
  }

  .done {
    background: var(--done);
  }

  .later {
    background: var(--later);
  }
</style>
