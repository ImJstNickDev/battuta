<script lang="ts">
  import type { Learner } from "../data/learner";
  import { PARTS, placeLabels } from "../data/minute";
  import type { Report } from "../data/run";
  import { duration, interval, number } from "../data/words";
  import Header from "./Header.svelte";
  import Rhythm from "./Rhythm.svelte";
  import "./theme.css";

  interface Props {
    learner: Learner;
    report: Report;
    onhome: () => void;
    onagain: () => void;
  }

  const { learner, report, onhome, onagain }: Props = $props();

  const byPace = $derived(
    report.lines.toSorted((a, b) => a.seconds / a.times.length - b.seconds / b.times.length),
  );
  const quickest = $derived(byPace[0]);
  const slowest = $derived(byPace.at(-1));
  const longest = $derived(Math.max(...report.lines.map((line) => line.seconds)));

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

<main class="inks results">
  <Header {learner} />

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

  <section class="minute" aria-labelledby="minute">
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

  <section class="rhythm" aria-label="Le tue righe, al ritmo in cui le hai scritte">
    {#if quickest && slowest}
      <h2>La riga più svelta, {duration(quickest.seconds)}</h2>
      <Rhythm line={quickest} seconds={longest} pace={report.pace} />
      <h2>La riga più lenta, {duration(slowest.seconds)}</h2>
      <Rhythm line={slowest} seconds={longest} pace={report.pace} />
      <p class="small soft">
        Ogni lettera è larga quanto il tempo che ti ha preso. Una riga più corta è una riga più veloce.
      </p>
    {/if}
  </section>

  <footer class="keyboard-columns">
    <p class="small soft">{learner.level}.<br />{learner.week}</p>
    <button type="button" class="space" onclick={onhome}>
      <span class="wide">Spazio per tornare all’alfabeto</span>
      <span class="narrow">Torna all’alfabeto</span>
    </button>
    <p class="again"><button type="button" class="action" onclick={onagain}>Riscrivi questa pagina</button></p>
  </footer>
</main>

<style>
  .results {
    display: grid;
    align-content: space-between;
    row-gap: 1.25rem;
    min-height: var(--height);
  }

  .summary p {
    max-width: 52rem;
    margin-top: 0.25rem;
  }

  .bar {
    display: flex;
    align-items: end;
    height: 2.5rem;
    margin: 0.5rem 0 0.375rem;
  }

  /* The height is how much gets written in that time. */
  .bar span {
    flex-basis: 0;
    height: 100%;
    background: var(--ink);
  }

  .bar .slow {
    height: 45%;
  }

  .bar .pauses {
    height: 3px;
  }

  .bar .corrections {
    background: var(--red);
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

  .rhythm h2:not(:first-child) {
    margin-top: 0.75rem;
  }

  .rhythm p {
    margin-top: 0.5rem;
  }

  footer {
    align-items: center;
    padding-bottom: 1.75rem;
  }

  .again {
    padding-left: 1.5rem;
  }

  .narrow {
    display: none;
  }

  @media (max-width: 700px) {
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
