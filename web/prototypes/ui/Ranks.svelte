<script lang="ts">
  import { inWords, type Progress } from "../data/progress.svelte";
  import { divisionsOf, RANKS, speedOf, standingName } from "../data/ranks";
  import Header from "./Header.svelte";
  import Key from "./Key.svelte";
  import Metronome from "./Metronome.svelte";
  import SpaceBar from "./SpaceBar.svelte";
  import "./theme.css";

  interface Props {
    progress: Progress;
    ground: string;
    onpath: () => void;
    ontest: () => void;
  }

  const { progress, ground, onpath, ontest }: Props = $props();

  const { standing, usual, goal, testable } = $derived(progress);

  function onkeydown(event: KeyboardEvent): void {
    if (event.key === "Escape") onpath();
  }
</script>

<svelte:window {onkeydown} />

<main class="battuta ranks {ground}">
  <Header here="ranks" {standing} {onpath} onranks={() => {}} />

  <div class="told">
    <h1>{standing ? standingName(standing) : "Ancora senza grado"}</h1>
    <p>
      Il grado dice quanto scrivi veloce. Si vince con una prova su un testo mai visto.
      {#if goal && standing}Per {standingName(goal)} servono {speedOf(goal)} parole al minuto: ora sei intorno a {inWords(usual)}.{/if}
    </p>
  </div>

  <ol>
    {#each RANKS as { name, tempo }, rank (name)}
      {@const now = standing?.rank === rank}
      {@const won = standing !== undefined && rank < standing.rank}
      <li class:now class:won>
        <span class="cap"><Key width={104} height={78} depth={14} radius={11} pressed={won} /></span>
        <span class="piece"><Metronome size={132} {tempo} beating={now} /></span>
        <strong>{name}</strong>
        <span class="divisions" aria-hidden="true">
          {#each { length: divisionsOf(rank) } as _, division (division)}
            <i class:has={won || (now && division <= (standing?.division ?? -1))}></i>
          {/each}
        </span>
        <span class="unseen">{won ? "superato" : now && standing ? `sei a ${standingName(standing)}` : "ancora chiuso"}</span>
      </li>
    {/each}
  </ol>

  <div class="press">
    {#if testable && goal}
      <SpaceBar onpress={ontest}>Spazio per la prova</SpaceBar>
    {:else if goal}
      <p>La prima prova si apre dopo la prima sfida.</p>
    {/if}
  </div>
</main>

<style>
  .ranks {
    display: grid;
    grid-template-rows: auto 1fr auto;
    min-height: var(--height);
    padding: calc(108 * var(--d)) var(--margin) calc(28 * var(--d));
  }

  h1 {
    font-size: calc(84 * var(--d));
  }

  .told p {
    max-width: 38em;
    margin-top: calc(12 * var(--d));
    font-size: max(1.125rem, calc(22 * var(--d)));
  }

  ol {
    display: grid;
    grid-template-columns: repeat(8, minmax(0, 1fr));
    align-items: center;
    padding: calc(60 * var(--d)) 0 calc(24 * var(--d));
  }

  li {
    --face: var(--key);
    --side: var(--key-side);
    /* A rank still closed is only a shape. */
    --case: var(--key-side);
    --window: var(--key);
    --rod: color-mix(in oklab, var(--key-side), var(--ink) 35%);

    position: relative;
    display: grid;
    justify-items: center;
    text-align: center;
  }

  .won {
    --face: var(--mine);
    --side: var(--mine-side);
    --case: var(--on-mine);
    --window: var(--mine);
    --rod: var(--mine-side);
  }

  .now {
    --face: var(--go);
    --side: var(--go-side);
    --case: var(--mine);
    --window: var(--key);
    --rod: var(--ink);
  }

  .piece {
    position: absolute;
    z-index: 1;
    top: calc(-84 * var(--d));
  }

  strong {
    margin-top: calc(12 * var(--d));
    font-size: max(1rem, calc(20 * var(--d)));
    font-weight: 600;
  }

  .now strong {
    font-weight: 800;
  }

  .divisions {
    display: flex;
    gap: 6px;
    height: 13px;
    margin-top: 8px;
  }

  .divisions i {
    width: 16px;
    border-radius: 2px;
    background: var(--key-side);
    transform: skewX(22.6deg);
  }

  .divisions .has {
    background: light-dark(#00606b, #46b4bf);
  }

  .press {
    width: min(35rem, 100%);
    margin: 0 auto;
    text-align: center;
  }

  @media (max-width: 1000px) {
    ol {
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: calc(110 * var(--d)) 0;
      padding-top: calc(110 * var(--d));
    }
  }

  @media (max-width: 560px) {
    ol {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
