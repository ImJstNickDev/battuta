<script lang="ts">
  import { untrack } from "svelte";
  import { advice, outcome } from "../data/advice";
  import { closeWithSpace, focused } from "../data/closing";
  import type { Learner } from "../data/learner";
  import type { Report } from "../data/run";
  import { number } from "../data/words";
  import "./theme.css";
  import Track from "./Track.svelte";

  interface Props {
    learner: Learner;
    report: Report;
    onclose: () => void;
  }

  const { learner, report, onclose }: Props = $props();

  const onkeydown = closeWithSpace(untrack(() => onclose));
  const corrected = $derived([...report.slips.values()].some((slip) => slip.corrected));
</script>

<svelte:window {onkeydown} />

<main class="lines sheet results">
  <p class="status small soft">
    <span>
      Più la linea è spessa, più tempo ti ha preso la lettera.
      {#if corrected}I punti sono gli errori che hai corretto.{/if}
    </span>
  </p>

  <Track {report} />

  <section>
    <h1 tabindex="-1" {@attach focused}>
      {number(report.speed)} battute al minuto{#if learner.before}, {learner.before.when} erano
        {number(learner.before.speed)}{/if}.
    </h1>
    <p>{number(report.accuracy)} giuste su 100 al primo colpo. {outcome(learner, report)}</p>
    <p>{advice(learner, report)}</p>
    <p class="small soft">
      {learner.level}. Il livello sale con la pratica, non con la velocità.
    </p>
  </section>

  <footer class="keyboard-columns">
    <button type="button" class="space" onclick={onclose}>
      <span class="wide">Spazio per chiudere</span><span class="narrow">Chiudi</span>
    </button>
  </footer>
</main>

<style>
  .results {
    grid-template-rows: auto auto minmax(min-content, 1fr) auto;
    grid-template-columns: minmax(0, 1fr);
  }

  .results > :not(footer),
  .results > :global(ol) {
    width: var(--column);
    margin-inline: auto;
  }

  section {
    align-self: center;
    padding: 1rem 0 1.25rem;
  }

  h1:focus-visible {
    outline: none;
  }

  section p {
    max-width: 52rem;
    margin-top: 0.375rem;
  }

  section .small {
    margin-top: 0.75rem;
  }

  .space {
    grid-column: 2;
  }

  .narrow {
    display: none;
  }

  @media (max-width: 780px) {
    /* On a phone the page is long: the answer comes before it. */
    section {
      order: -1;
    }

    footer {
      margin-top: 1.75rem;
    }

    .space {
      grid-column: 1;
    }
  }

  @media (hover: none) and (pointer: coarse) {
    .narrow {
      display: inline;
    }

    .wide {
      display: none;
    }
  }
</style>
