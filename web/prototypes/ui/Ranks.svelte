<script lang="ts">
  import { inWords, type Progress } from "../data/progress.svelte";
  import { placeOf, RANKS, speedOf, standingName, STANDINGS } from "../data/ranks";
  import Header from "./Header.svelte";
  import SpaceBar from "./SpaceBar.svelte";
  import Stairs from "./Stairs.svelte";
  import Upright from "./Upright.svelte";
  import "./theme.css";

  interface Props {
    progress: Progress;
    ground: string;
    /** The place before the test, when the test has just given another one. */
    from?: number | undefined;
    onpath: () => void;
    ontest: () => void;
  }

  const { progress, ground, from, onpath, ontest }: Props = $props();

  /** As many steps as the path has: two behind, four or more ahead. */
  const SHOWN = 7;
  /** A test makes sense when its speed is near. */
  const NEAR = 0.9;

  const { standing, usual, began, goal, testable, points } = $derived(progress);
  const place = $derived(standing ? placeOf(standing) : -1);
  const first = $derived(Math.max(0, Math.min(place - 2, STANDINGS.length - SHOWN)));
  const needed = $derived(goal ? speedOf(goal) : 0);
  const ready = $derived(testable && inWords(usual) >= NEAR * needed);

  function onkeydown(event: KeyboardEvent): void {
    if (event.key === "Escape") onpath();
  }
</script>

<svelte:window {onkeydown} />

<main class="battuta ranks {ground}">
  <Header here="ranks" {progress} {onpath} onranks={() => {}} />

  <div class="told">
    <h1>{points > 0 ? `${inWords(usual)} parole al minuto` : "Ancora senza grado"}</h1>
    {#if standing && began}<p>Il primo giorno erano {inWords(began)}.</p>{/if}
    {#if standing}
      <p>
        Il grado si vince con una prova di due minuti.
        {#if testable && !ready}<button type="button" onclick={ontest}>Fai la prova adesso</button>{/if}
      </p>
    {:else}
      <p>Il grado dice quanto scrivi veloce. La prima prova si apre dopo la prima sfida.</p>
    {/if}
  </div>

  <div class="stairs">
    <Stairs
      count={SHOWN}
      here={standing ? place - first : -1}
      from={from === undefined ? undefined : from - first}
      tempo={RANKS[standing?.rank ?? 0]?.tempo ?? 0}
      behindFirst={first > 0 || !standing || from === -1}
      need={290}
      tail={190}
    >
      {#snippet step(index, state, seen)}
        {@const one = STANDINGS[first + index]}
        {#if state === "now" && standing}
          <div class="strike mine">
            <h2 style:--letters={standingName(standing).length}><Upright text={standingName(standing)} /></h2>
            {#if goal}
              <p><Upright text="A {needed} parole al minuto" /><br /><Upright text="diventi {standingName(goal)}." /></p>
              <SpaceBar
                label={ready ? "Premi spazio per la prova" : "Premi spazio per allenarti"}
                onpress={ready ? ontest : onpath}
              />
            {:else}<p><Upright text="Più su non si può." /></p>{/if}
          </div>
        {:else if one}
          <div class="other" style:width="{seen}px">
            <p class="name"><Upright text={standingName(one)} /></p>
            {#if speedOf(one) > 0}
              <p class="speed"><Upright text={String(speedOf(one))} /></p>
              <p class="unit" class:unseen={index < SHOWN - 1}><Upright text="parole al minuto" /></p>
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

  .told button {
    text-decoration: underline 1px;
    text-underline-offset: 0.25em;
  }

  .told button:hover {
    text-decoration-thickness: 2px;
  }

  /* The highest jumps begin where the title ends. */
  @media (min-width: 641px) {
    .told p {
      max-width: 48vw;
    }
  }

  .other {
    --left: max(0.625rem, calc(14 * var(--d)));

    container-type: inline-size;
    padding: calc(14 * var(--d)) 0 0 var(--left);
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

  /* All of the same size: on a narrow step there has to be room for "Moderato 3". */
  .name {
    font-size: min(max(1.0625rem, calc(23 * var(--d))), calc((var(--narrow) - var(--left)) / 5.6));
    font-weight: 700;
  }

  /* Words a minute, as in the title. */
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
