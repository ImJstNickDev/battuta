<script lang="ts">
  import { type Stop, TASKS, UNITS } from "../data/course";
  import { GOAL, type Progress } from "../data/progress.svelte";
  import { RANKS } from "../data/ranks";
  import Header from "./Header.svelte";
  import SpaceBar from "./SpaceBar.svelte";
  import Stairs from "./Stairs.svelte";
  import { groundOf } from "./stairs";
  import Stars from "./Stars.svelte";
  import Upright from "./Upright.svelte";
  import "./theme.css";

  interface Place {
    readonly unit: number;
    readonly stop: number;
  }

  interface Props {
    progress: Progress;
    /** The stop just left: the ball is still there, and then moves on. */
    from: Place | undefined;
    onopen: (place: Place) => void;
    onranks: () => void;
  }

  const { progress, from, onopen, onranks }: Props = $props();

  /** Units that open letters: the ones after them train the slowest pairs. */
  const ALL = UNITS.length - 1;
  const WEEK = ["lun", "mar", "mer", "gio", "ven", "sab", "dom"];

  // svelte-ignore state_referenced_locally
  let shown = $state(progress.unit);
  const today = $derived(shown === progress.unit);
  const past = $derived(shown < progress.unit);
  const unit = $derived(UNITS[shown]);
  const next = $derived(UNITS[shown + 1]);
  const stops = $derived(unit?.stops ?? []);
  const days = $derived(progress.days.length);
  /** The days done, then today if it is still to be counted, then the ones left. */
  const week = $derived.by(() => {
    const { today: now, days: done } = progress;
    const named = done.includes(now) ? done : [...done, now];
    return Array.from({ length: Math.max(GOAL, done.length) }, (_, index) => {
      const day = named[index];
      const name = day === now ? "oggi" : (WEEK[day ?? -1] ?? "");
      return { name, state: index < done.length ? "done" : name && "now" };
    });
  });
  /** A new unit has nothing behind: the ball comes in from the edge. */
  const start = $derived(from && (from.unit === shown ? from.stop : -1));

  /** Two words on a step still to come: what its name does not say, or how long it takes. */
  function hintOf({ kind, time }: Stop): string {
    if (kind === "challenge") return `apre ${next?.title ?? "un’altra coppia"}`;
    return kind === "rain" ? "di parole" : time;
  }

  /** The arrows go from step to step: Tab would have to pass through all of them. */
  function onkeydown(event: KeyboardEvent): void {
    const way = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (!way || (event.target instanceof Element && event.target.closest("form"))) return;
    const steps = [...document.querySelectorAll<HTMLElement>(".path .step button")];
    if (steps.length === 0) return;
    event.preventDefault();
    const at = steps.findIndex((step) => step === document.activeElement);
    steps[at < 0 ? steps.length - 1 + Math.min(0, way) : at + way]?.focus();
  }
</script>

<svelte:window {onkeydown} />

<main class="battuta page {groundOf(shown)}">
  <Header here="path" {progress} onpath={() => (shown = progress.unit)} {onranks} />

  <div class="told">
    <h1>{unit?.heading}</h1>
    {#if past || unit?.reason}<p>{past ? unit?.gain : unit?.reason}</p>{/if}
    <nav aria-label="Unità del percorso">
      <span>{shown < ALL ? `Unità ${shown + 1} di ${ALL}` : "Dopo l’alfabeto"}</span>
      <button type="button" aria-label="Unità precedente" disabled={shown === 0} onclick={() => (shown -= 1)}
        ><svg viewBox="0 0 12 20" aria-hidden="true"><path d="M10 2L3 10l7 8" /></svg></button
      >
      <button type="button" aria-label="Unità successiva" disabled={!next} onclick={() => (shown += 1)}
        ><svg viewBox="0 0 12 20" aria-hidden="true"><path d="M2 2l7 8-7 8" /></svg></button
      >
    </nav>
    {#if !today}
      <div class="back">
        <SpaceBar label="Premi spazio per tornare a oggi" onpress={() => (shown = progress.unit)} />
      </div>
    {:else if days > 0}
      <!-- On the first day there is nothing to count. -->
      <p class="week">
        {days < GOAL ? "Obiettivo della settimana" : "Settimana completa"}: {days} {days === 1 ? "giorno" : "giorni"} su {GOAL}
        <span aria-hidden="true">{#each week as { name, state }, index (index)}<i class={state}><b>{name}</b></i>{/each}</span>
      </p>
    {/if}
  </div>

  <div class="path">
    {#key shown}
      <Stairs
        count={stops.length + 1}
        here={today ? progress.stop : -1}
        from={today ? start : undefined}
        ball={today}
        behind={past ? stops.length - 1 : -1}
        tempo={RANKS[progress.standing?.rank ?? 0]?.tempo ?? 50}
        behindFirst={shown > 0}
        need={300}
      >
        {#snippet step(index, state)}
          {@const stop = stops[index]}
          {#if !stop}
            <div class="sign prize">
              <p class="name"><Upright text={next?.title ?? "Un’altra coppia"} /></p>
              <p class="time"><Upright text={next ? (shown + 1 < ALL ? `unità ${shown + 2}` : "dopo l’alfabeto") : "la scelgono i tuoi tempi"} /></p>
            </div>
          {:else if state === "now"}
            <div class="strike today">
              <h2 style:--letters={stop.name.length}><Upright text={stop.name} /></h2>
              <p><Upright text={stop.time} />{#if TASKS[stop.kind]}<br /><Upright text={TASKS[stop.kind] ?? ""} />{/if}</p>
              <div class="prizes"><Stars won={0} /></div>
              <SpaceBar label="Premi spazio per cominciare" onpress={() => onopen({ unit: shown, stop: index })} />
            </div>
          {:else if state === "done"}
            <button type="button" class="sign" tabindex="-1" onclick={() => onopen({ unit: shown, stop: index })}>
              <span class="name"><Upright text={stop.name} /></span>
              <Stars won={progress.marksOf(shown, index)} />
            </button>
          {:else}
            <div class="sign">
              <p class="name"><Upright text={stop.name} /></p>
              <p class="time"><Upright text={hintOf(stop)} /></p>
            </div>
          {/if}
        {/snippet}
      </Stairs>
    {/key}
  </div>
</main>

<style>
  .page {
    display: grid;
    grid-template-rows: auto minmax(26rem, 1fr);
    min-height: var(--height);
  }

  .path {
    display: grid;
    grid-area: 2 / 1;
    overflow: clip;
    /* The ball of the logo and the steps share the air under the header. */
    overflow-clip-margin: 4.5rem;
    min-width: 0;
  }

  .told {
    z-index: 1;
    grid-area: 2 / 1;
    align-self: start;
    width: fit-content;
    max-width: min(max(46rem, calc(780 * var(--d))), 100% - 2 * var(--margin));
    margin: calc(12 * var(--d)) var(--margin) 0;
  }

  h1 {
    font-size: max(2.25rem, calc(68 * var(--d)));
  }

  .told p {
    margin-top: calc(10 * var(--d));
    font-size: max(1.125rem, calc(23 * var(--d)));
  }

  nav {
    display: flex;
    align-items: center;
    margin-top: calc(6 * var(--d));
  }

  nav span {
    margin-right: 0.5rem;
  }

  nav button {
    display: grid;
    place-content: center;
    width: 2rem;
    height: 1.75rem;
  }

  nav button:disabled {
    color: var(--later);
    cursor: auto;
  }

  nav button:enabled:hover {
    background: var(--later);
  }

  nav svg {
    width: 0.625rem;
    fill: none;
    stroke: currentcolor;
    stroke-width: 3;
  }

  .told .week {
    margin-top: calc(4 * var(--d));
  }

  /* The days are steps too: done, today, still to come. */
  .week span {
    display: inline-flex;
    gap: 4px;
    margin-left: 1em;
    vertical-align: middle;
    font-size: max(0.9375rem, calc(18 * var(--d)));
    line-height: 1;
  }

  .week i {
    display: grid;
    place-content: center;
    width: 3.25em;
    height: 1.625em;
    background: var(--later);
    font-style: normal;
    transform: skewX(var(--lean));
  }

  .week b {
    transform: skewX(calc(-1 * var(--lean)));
  }

  .week .done {
    background: var(--done);
    color: var(--on-done);
  }

  .week .now {
    background: var(--strike);
    color: var(--on-strike);
  }

  .back {
    width: fit-content;
    margin: calc(20 * var(--d)) 0 0 1rem;
    transform: skewX(var(--lean));
  }

  /* What is written on a step. */
  .sign {
    position: absolute;
    inset: 0;
    display: grid;
    gap: calc(4 * var(--d)) 0;
    align-content: start;
    padding: calc(14 * var(--d)) 0.25rem 0 max(0.75rem, calc(18 * var(--d)));
    font-size: max(1rem, calc(19 * var(--d)));
    line-height: 1.25;
  }

  .sign .name {
    font-size: max(1.0625rem, calc(23 * var(--d)));
    font-weight: 700;
    line-height: 1.15;
  }

  /* The last step leaves the window: its words stay in sight. */
  .prize.sign {
    right: auto;
    width: max-content;
    max-width: 9em;
    padding-left: max(1rem, calc(24 * var(--d)));
  }

  .prize .name {
    font-size: max(1.25rem, calc(44 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.02em;
  }

  button.sign {
    width: 100%;
    --missing: color-mix(in oklab, var(--done), var(--on-done) 34%);
  }

  button.sign:hover {
    background: color-mix(in oklab, var(--done), var(--on-done) 16%);
  }

  .today {
    grid-template-rows: auto auto minmax(0, 1fr) auto;
    animation: appear 200ms;
  }

  /* Three stars to win, still pale. */
  .prizes {
    --missing: light-dark(var(--later), color-mix(in oklab, var(--strike), var(--later) 35%));

    align-self: center;
    font-size: max(1.375rem, calc(36 * var(--d)));
    line-height: 1;
  }

  /* No room for the title beside the steps. */
  @media (max-width: 640px) {
    .page {
      grid-template-rows: auto auto minmax(22rem, 1fr);
    }

    .path {
      grid-row: 3;
    }

    .week span {
      display: flex;
      margin: 0.5rem 0 0 0.25rem;
    }
  }

  @keyframes appear {
    from {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .today {
      animation: none;
    }
  }
</style>
