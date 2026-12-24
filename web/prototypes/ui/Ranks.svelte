<script lang="ts">
  import { inWords, type Progress } from "../data/progress.svelte";
  import { RANKS, speedOf, standingName } from "../data/ranks";
  import Header from "./Header.svelte";
  import SpaceBar from "./SpaceBar.svelte";
  import Stairs from "./Stairs.svelte";
  import Upright from "./Upright.svelte";
  import "./theme.css";

  interface Props {
    progress: Progress;
    ground: string;
    /** The rank before the test, when the test has just given another one. */
    from?: number | undefined;
    onpath: () => void;
    ontest: () => void;
  }

  const { progress, ground, from, onpath, ontest }: Props = $props();

  const { standing, usual, goal, testable } = $derived(progress);
  const here = $derived(standing?.rank ?? -1);

  function onkeydown(event: KeyboardEvent): void {
    if (event.key === "Escape") onpath();
  }
</script>

<svelte:window {onkeydown} />

<main class="battuta ranks {ground}">
  <Header here="ranks" {onpath} onranks={() => {}} />

  <div class="told">
    <h1>{standing ? "Quanto scrivi veloce" : "Ancora senza grado"}</h1>
    <p>Il grado si vince con una prova di due minuti, su un testo mai visto.</p>
    {#if !testable && goal}<p>La prima prova si apre dopo la prima sfida.</p>{/if}
  </div>

  <div class="stairs">
    <Stairs count={RANKS.length} {here} {from} tempo={RANKS[here]?.tempo ?? 0} need={330}>
      {#snippet step(index, state)}
        {@const { name = "", speeds = [] } = RANKS[index] ?? {}}
        {#if state === "now" && standing}
          <div class="strike mine">
            <h2 style:--letters={standingName(standing).length}><Upright text={standingName(standing)} /></h2>
            {#if speeds.length > 1}
              <ol>
                {#each speeds as speed, division (speed)}
                  <li class:won={division <= standing.division}><Upright text={standingName({ rank: index, division })} /></li>
                {/each}
              </ol>
            {/if}
            <p>
              <Upright text="Ora scrivi {inWords(usual)} parole al minuto." /><br />
              <Upright text={goal ? `Per ${standingName(goal)} ne servono ${speedOf(goal)}.` : "Più su non si può."} />
            </p>
            {#if goal}<SpaceBar label="Premi spazio per la prova" onpress={ontest} />{/if}
          </div>
        {:else}
          <div class="other">
            <p class="name"><Upright text={name} /></p>
            <p><Upright text={index > 0 ? `${speeds[0]}\u00a0parole al\u00a0minuto` : "si\u00a0parte da\u00a0qui"} /></p>
            <span class="unseen">{state === "done" ? "superato" : "da raggiungere"}</span>
          </div>
        {/if}
      {/snippet}
    </Stairs>
  </div>
</main>

<style>
  .ranks {
    display: grid;
    grid-template-rows: auto minmax(30rem, 1fr);
    min-height: var(--height);
  }

  .stairs {
    display: grid;
    grid-area: 2 / 1;
    min-width: 0;
  }

  .told {
    z-index: 1;
    grid-area: 2 / 1;
    align-self: start;
    max-width: min(44rem, 100% - 2 * var(--margin));
    margin: calc(12 * var(--d)) var(--margin) 0;
  }

  h1 {
    font-size: max(2.25rem, calc(68 * var(--d)));
  }

  .told p {
    margin-top: calc(10 * var(--d));
    font-size: max(1.125rem, calc(23 * var(--d)));
  }

  .other {
    display: grid;
    gap: calc(4 * var(--d));
    padding: calc(14 * var(--d)) 0 0 max(0.75rem, calc(16 * var(--d)));
    font-size: max(1rem, calc(19 * var(--d)));
  }

  .name {
    font-size: max(1.0625rem, calc(22 * var(--d)));
    font-weight: 700;
  }

  /* The three divisions of the rank, as far as you have come. */
  ol {
    display: flex;
    gap: 5px;
  }

  @container (max-width: 18rem) {
    ol {
      display: none;
    }
  }

  li {
    padding: calc(5 * var(--d)) calc(12 * var(--d));
    background: color-mix(in srgb, var(--strike), var(--on-strike) 12%);
    font-size: max(1rem, calc(19 * var(--d)));
    font-weight: 600;
  }

  li.won {
    background: var(--on-strike);
    color: var(--strike);
  }

  /* No room for the title beside the steps. */
  @media (max-width: 640px) {
    .ranks {
      grid-template-rows: auto auto minmax(24rem, 1fr);
    }

    .stairs {
      grid-row: 3;
    }
  }

  .mine {
    grid-template-rows: auto auto auto minmax(0, 1fr);
    gap: calc(10 * var(--d)) 0;
  }
</style>
