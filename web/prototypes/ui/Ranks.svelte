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
  <Header here="ranks" {progress} {onpath} onranks={() => {}} />

  <div class="told">
    <h1>{standing ? "Quanto scrivi veloce" : "Ancora senza grado"}</h1>
    <p>Il grado si vince con una prova di due minuti, su un testo mai visto.</p>
    {#if !testable && goal}<p>La prima prova si apre dopo la prima sfida.</p>{/if}
  </div>

  <div class="stairs">
    <Stairs count={RANKS.length} {here} {from} tempo={RANKS[here]?.tempo ?? 0} behindFirst={here < 0 || from === -1} need={280} tail={190}>
      {#snippet step(index, state, seen)}
        {@const { name = "", speeds = [] } = RANKS[index] ?? {}}
        {#if state === "now" && standing}
          <div class="strike mine">
            <h2 style:--letters={standingName(standing).length}><Upright text={standingName(standing)} /></h2>
            <p>
              <Upright text="Ora scrivi {inWords(usual)} parole al minuto." /><br />
              <Upright text={goal ? `Per ${standingName(goal)} ne servono ${speedOf(goal)}.` : "Più su non si può."} />
            </p>
            {#if goal}<SpaceBar label="Premi spazio per la prova" onpress={ontest} />{/if}
          </div>
        {:else}
          <div class="other" style:width="{seen}px">
            <p class="name" style:--letters={name.length}><Upright text={name} /></p>
            {#if index > 0}
              <p class="speed"><Upright text={String(speeds[0])} /></p>
              <p class="unit" class:unseen={index < RANKS.length - 1}><Upright text="parole al minuto" /></p>
            {:else}<p><Upright text="si parte da qui" /></p>{/if}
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
    max-width: min(max(44rem, calc(740 * var(--d))), 100% - 2 * var(--margin));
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
    container-type: inline-size;
    padding: calc(14 * var(--d)) 0.25rem 0 max(0.75rem, calc(16 * var(--d)));
  }

  /* The last step may be partly, or almost all, out of the window. */
  @container (max-width: 200px) {
    .unit {
      opacity: 0;
    }
  }

  @container (max-width: 56px) {
    .other > * {
      opacity: 0;
    }
  }

  .name {
    font-size: min(max(1.0625rem, calc(23 * var(--d))), calc(100cqi / (0.58 * var(--letters))));
    font-weight: 700;
  }

  /* Words a minute, as it says on the white step. */
  .speed {
    font-size: max(1.75rem, calc(46 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.1;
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
    gap: calc(10 * var(--d)) 0;
  }
</style>
