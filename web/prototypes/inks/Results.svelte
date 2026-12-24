<script lang="ts">
  import { advice } from "../data/advice";
  import type { Learner } from "../data/learner";
  import type { Report } from "../data/run";
  import { number } from "../data/words";
  import Rhythm from "./Rhythm.svelte";
  import "./theme.css";

  interface Props {
    learner: Learner;
    report: Report;
    onhome: () => void;
    onagain: () => void;
  }

  const { learner, report, onhome, onagain }: Props = $props();

  const opened = performance.now();
  function onkeydown(event: KeyboardEvent): void {
    if (event.target instanceof Element && event.target.closest("form, a, button")) return;
    if (event.key !== " " || event.repeat) return;
    event.preventDefault();
    // One space more, by habit after the last word, does not turn the page.
    if (event.timeStamp - opened > 1000) onhome();
  }
</script>

<svelte:window {onkeydown} />

<main class="inks sheet results">
  <p class="status small soft">
    <span>
      Ogni lettera è larga quanto il tempo che ti ha preso.
      {#if report.slips.size > 0}In rosso, gli errori e il tempo per correggerli.{/if}
    </span>
  </p>

  <Rhythm {report} />

  <section aria-live="polite">
    <h1>
      {number(report.speed)} battute al minuto, {number(report.accuracy)} giuste su 100 al primo colpo.
    </h1>
    <p>{advice(report)}</p>
    <p class="soft">{learner.trend}</p>
  </section>

  <footer class="keyboard-columns">
    <p class="small soft">{learner.level}. Il livello sale con la pratica, non con la velocità.</p>
    <button type="button" class="space" onclick={onhome}>
      <span class="wide">Spazio per tornare all’alfabeto</span>
      <span class="narrow">Torna all’alfabeto</span>
    </button>
    <p class="small tomorrow">
      Per oggi hai finito. {learner.tomorrow}
      <button type="button" class="action" onclick={onagain}>Ancora una pagina</button>
    </p>
  </footer>
</main>

<style>
  .results {
    grid-template-rows: auto auto minmax(min-content, 1fr) auto;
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

  section p {
    max-width: 46rem;
    margin-top: 0.375rem;
  }

  footer {
    align-items: center;
    padding-bottom: 1.75rem;
  }

  footer > :first-child {
    max-width: 19rem;
    padding-right: 1.5rem;
  }

  .tomorrow {
    max-width: 24rem;
    padding-left: 1.5rem;
  }

  .narrow {
    display: none;
  }

  @media (max-width: 700px) {
    /* On a phone the page is long: the answer comes before it. */
    section {
      order: -1;
    }

    footer {
      margin-top: 1.75rem;
    }

    .tomorrow {
      padding: 0;
    }
  }

  /* A touch screen: nothing to press, nothing to type again. */
  @media (hover: none) and (pointer: coarse) {
    .narrow {
      display: inline;
    }

    .wide,
    .action {
      display: none;
    }
  }
</style>
