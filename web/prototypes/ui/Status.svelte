<script lang="ts">
  import { GOAL, type Progress } from "../data/progress.svelte";
  import type { Snippet } from "svelte";
  import Key from "./Key.svelte";

  const { progress, children }: { progress: Progress; children: Snippet } = $props();

  const DAYS = ["lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato", "domenica"];
  const whole = new Intl.NumberFormat("it-IT", { useGrouping: "always" });

  const { level, days, today } = $derived(progress);
  const reached = $derived(days.length >= GOAL);
</script>

<footer>
  <div class="level">
    <div class="badge"><Key width={52} height={48} depth={8} radius={9} /><b>{level.number}</b></div>
    <div class="way">
      <p><strong>{level.name}</strong></p>
      <div class="bar"><i style:transform="translateX({100 * level.share - 100}%)"></i></div>
      <p class="small">Ancora {whole.format(level.missing)} punti al livello {level.number + 1}</p>
    </div>
  </div>
  <div class="middle">{@render children()}</div>
  <div class="week">
    <ul>
      {#each DAYS as day, index (day)}
        {@const done = days.includes(index)}
        <li class:done class:today={index === today && !done}>
          <span aria-hidden="true">{day.charAt(0).toUpperCase()}</span>
          <span class="unseen">{day}{done ? ", fatto" : index === today ? ", oggi" : ""}</span>
        </li>
      {/each}
    </ul>
    <p class="small">
      {#if reached}Obiettivo della settimana raggiunto{:else}{days.length} {days.length === 1 ? "giorno" : "giorni"} su {GOAL} questa settimana{/if}
    </p>
  </div>
</footer>

<style>
  footer {
    position: absolute;
    z-index: 2;
    inset: auto 0 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 31rem) minmax(0, 1fr);
    gap: 1.5rem;
    align-items: center;
    padding: 0 var(--margin) calc(28 * var(--d));
  }

  .level {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 1rem;
    align-items: center;
    max-width: 21rem;
  }

  .badge {
    --face: var(--mine);
    --side: var(--mine-side);
    --d: 1px;

    position: relative;
    color: var(--on-mine);
  }

  .badge b {
    position: absolute;
    inset: 0 0 8px;
    display: grid;
    place-content: center;
    font-size: 1.625rem;
    font-weight: 800;
  }

  strong {
    font-weight: 700;
  }

  .small {
    font-size: 1rem;
  }

  .way .small {
    margin-top: 0.25rem;
  }

  .week {
    justify-self: end;
    text-align: right;
  }

  ul {
    display: flex;
    gap: 0.375rem;
    justify-content: end;
    margin-bottom: 0.875rem;
  }

  li {
    display: grid;
    place-content: center;
    width: 2.25rem;
    height: 2.125rem;
    border-radius: 7px;
    background: var(--key);
    box-shadow: 0 5px 0 var(--key-side);
    font-size: 1.0625rem;
    font-weight: 600;
  }

  .today {
    background: var(--go);
    box-shadow: 0 5px 0 var(--go-side);
    color: var(--on-go);
  }

  .done {
    background: var(--mine);
    box-shadow: none;
    color: var(--on-mine);
    translate: 0 5px;
  }

  @media (max-width: 1100px) {
    footer {
      grid-template-columns: 1fr 1fr;
      gap: 1rem 2rem;
    }

    .middle {
      grid-row: 1;
      grid-column: 1 / -1;
    }
  }

  @media (max-width: 560px) {
    footer {
      grid-template-columns: minmax(0, 1fr);
    }

    .middle {
      grid-column: 1;
    }

    .week {
      justify-self: start;
      text-align: left;
    }

    ul {
      justify-content: start;
    }
  }
</style>
