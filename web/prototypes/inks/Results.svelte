<script lang="ts">
  import { untrack } from "svelte";
  import { advice, outcome } from "../data/advice";
  import { closeWithSpace, focused } from "../data/closing";
  import type { Learner } from "../data/learner";
  import type { Report } from "../data/run";
  import { number } from "../data/words";
  import Rhythm from "./Rhythm.svelte";
  import "./theme.css";

  interface Props {
    learner: Learner;
    report: Report;
    onclose: () => void;
  }

  const { learner, report, onclose }: Props = $props();

  const onkeydown = closeWithSpace(untrack(() => onclose));
</script>

<svelte:window {onkeydown} />

<main class="inks sheet results">
  <p class="status small soft">
    <span>
      Ogni lettera è larga quanto il tempo che ti ha preso.
      {#if report.slips.size > 0}In rosso gli errori, sottolineati quelli che hai corretto.{/if}
    </span>
  </p>

  <Rhythm {report} />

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
  }

  .results > :not(footer) {
    width: var(--column);
    margin-inline: auto;
  }

  /* The slowest lines go on up to the margin of the window. */
  .results > :global(ol) {
    margin-left: calc((100% - var(--column)) / 2);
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

  footer {
    padding-bottom: 1.75rem;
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
