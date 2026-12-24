<script lang="ts">
  import type { Learner } from "../data/learner";
  import { PARTS, placeLabels } from "../data/minute";
  import type { Report } from "../data/run";
  import { duration, interval, number } from "../data/words";
  import Header from "./Header.svelte";
  import Timetable from "./Timetable.svelte";
  import "./theme.css";

  interface Props {
    learner: Learner;
    report: Report;
    onhome: () => void;
    onagain: () => void;
  }

  const { learner, report, onhome, onagain }: Props = $props();

  let width = $state(0);
  const labels = $state([0, 0, 0, 0]);

  const places = $derived(placeLabels(report.minute, width, labels));

  function onkeydown(event: KeyboardEvent): void {
    if (event.target instanceof Element && event.target.closest("form, a, button")) return;
    if (event.key !== " ") return;
    event.preventDefault();
    onhome();
  }
</script>

<svelte:window {onkeydown} />

<main class="lines results">
  <Header />

  <section class="summary" aria-live="polite">
    <h1>
      {number(report.speed)} battute al minuto, {number(report.accuracy)} giuste su 100 al primo colpo.
    </h1>
    <p class="soft">
      {number(report.keystrokes)} battute in {duration(report.seconds)}.
      {#if report.costliest}
        La coppia {report.costliest.pair} ti ha fermato di più: {interval(report.costliest.time)} a colpo,
        contro i {interval(report.pace)} del tuo passo. Domani la ritrovi nelle frasi.
      {/if}
    </p>
  </section>

  <section class="page" aria-labelledby="page">
    <h2 id="page">La pagina, secondo per secondo</h2>
    <p class="small soft">
      Più la linea scende, più vai veloce. La distanza da quella sottile è tempo perso. Le tacche sono errori
      corretti, i tagli errori rimasti.
    </p>
    <Timetable {report} />
  </section>

  <section aria-labelledby="minute">
    <h2 id="minute">Dove se ne va un minuto</h2>
    <div class="bar" aria-hidden="true">
      {#each PARTS as [part] (part)}<span class={part} style:flex-grow={report.minute[part]}></span>{/each}
    </div>
    <dl class="small" bind:clientWidth={width}>
      {#each PARTS as [part, name], index (part)}
        <div style:left="{places[index]}px" bind:offsetWidth={labels[index]}>
          <dt>{name}</dt>
          <dd>{number(report.minute[part])} secondi</dd>
        </div>
      {/each}
    </dl>
  </section>

  <footer>
    <p class="small soft">{learner.level}.<br />{learner.week}</p>
    <button type="button" class="space" onclick={onhome}>
      <span class="wide">Spazio per tornare alla tastiera</span>
      <span class="narrow">Torna alla tastiera</span>
    </button>
    <p class="again"><button type="button" class="action" onclick={onagain}>Riscrivi questa pagina</button></p>
  </footer>
</main>

<style>
  .results {
    display: grid;
    grid-template-rows: auto auto minmax(14rem, 1fr) auto auto;
    row-gap: 1rem;
    height: var(--height);
    min-height: 38rem;
  }

  .summary p {
    max-width: 62rem;
    margin-top: 0.25rem;
  }

  .page {
    display: grid;
    grid-template-rows: auto auto minmax(0, 1fr);
    max-height: 38rem;
  }

  .page p {
    margin-bottom: 0.75rem;
  }

  .bar {
    display: flex;
    align-items: center;
    height: 1.5rem;
    margin: 0.375rem calc(-1 * var(--margin)) 0.375rem 0;
    padding-right: var(--margin);
  }

  /* The line again: as thick as what gets written in that time. */
  .bar span {
    flex-basis: 0;
    height: 1.375rem;
    background: var(--ink);
  }

  .bar .slow {
    height: 0.625rem;
  }

  .bar .pauses {
    height: 2px;
  }

  .bar .corrections {
    background: repeating-linear-gradient(90deg, var(--ink) 0 9px, transparent 9px 15px);
  }

  dl {
    position: relative;
    height: 2.9em;
  }

  dl div {
    position: absolute;
    white-space: nowrap;
  }

  dd {
    color: var(--soft);
  }

  footer {
    display: grid;
    grid-template-columns: 25fr 41.7fr 33.3fr;
    align-items: center;
    padding-bottom: 1.75rem;
  }

  .again {
    padding-left: 2.5rem;
  }

  .narrow {
    display: none;
  }

  @media (max-width: 700px) {
    .results {
      display: block;
      height: auto;
    }

    .results > :global(*) {
      margin-bottom: 1.5rem;
    }

    footer {
      grid-template-columns: minmax(0, 1fr);
      gap: 1rem;
    }

    .again {
      padding: 0;
    }
  }

  /* A touch screen: nothing to press, nothing to type again. */
  @media (hover: none) and (pointer: coarse) {
    .narrow {
      display: inline;
    }

    .wide,
    .again {
      display: none;
    }
  }
</style>
