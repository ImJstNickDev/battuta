<script lang="ts">
  import type { Stop } from "../data/course";
  import type { Run } from "../data/score";
  import { begin, type Slip } from "../data/session";
  import { directions } from "../data/keyboard";
  import Hands from "./Hands.svelte";
  import { TextPage } from "./text";
  import "./theme.css";

  interface Props {
    stop: Stop;
    ground: string;
    /** Letters printed on the keys: the ones already met. */
    known: ReadonlySet<string>;
    /** The first page of all: it says where the hands go, and what a mistake is. */
    first: boolean;
    /** Milliseconds between two keys, as a rule. */
    pace: number;
    onfinish: (run: Run) => void;
    onleave: () => void;
  }

  const { stop, ground, known, first, pace, onfinish, onleave }: Props = $props();

  /** A sprint ends with its time, not with its text. */
  const SPRINT = 30;

  let sheet: HTMLElement;
  let wanted = $state<string>();
  let slipped = $state<string>();
  let begun = $state(false);
  let words = $state(0);
  let share = $state(0);
  let best = $state(0);
  let mistake = $state.raw<Slip>();
  const sprint = $derived(stop.kind === "sprint");

  const name = (character: string) => (character === " " ? "lo spazio" : `la ${character}`);
  const note = $derived.by(() => {
    if (first && mistake) {
      return `Hai premuto ${name(mistake.typed)} invece ${mistake.wanted === " " ? "dello spazio" : `della ${mistake.wanted}`}. Niente di grave: vai avanti.`;
    }
    if (first && !begun) return "Appoggia gli indici sui due tasti col rilievo, f e j. Poi guarda qui, non i tasti.";
    if (sprint && !begun) return "Trenta secondi un po’ più veloci del solito. Il tempo parte con la prima lettera.";
    if (stop.kind === "challenge" && !begun) return "Per passare servono 95 lettere giuste su 100. Vai con calma.";
    if (stop.kind === "exam" && !begun) return "Contano la velocità e le lettere giuste: ne servono 95 su 100.";
    return "";
  });

  function start(field: HTMLTextAreaElement) {
    let fading: ReturnType<typeof setTimeout> | undefined;
    let ending: ReturnType<typeof setTimeout> | undefined;
    const session = begin(field, {
      lines: stop.lines,
      page: new TextPage(sheet, stop.lines),
      fresh: new Set(stop.fresh),
      patience: Math.max(900, 3 * pace),
      onneed: (character) => (wanted = character),
      onbegin() {
        begun = true;
        if (sprint) ending = setTimeout(() => session.finish(), SPRINT * 1000);
      },
      onslip(slip) {
        mistake ??= slip;
        slipped = slip.typed;
        clearTimeout(fading);
        fading = setTimeout(() => (slipped = undefined), 700);
      },
      onword(run, behind) {
        words = run;
        best = Math.max(best, run);
        share = behind;
      },
      onfinish,
    });
    field.focus({ preventScroll: true });
    return () => {
      clearTimeout(fading);
      clearTimeout(ending);
      session.stop();
    };
  }
</script>

<main class="battuta lesson {ground}">
  <header>
    <button type="button" onclick={onleave}>Esc per uscire</button>
    <div class="bar" class:sprint class:begun>
      <i style:transform={sprint ? undefined : `translateX(${100 * share - 100}%)`} style:--time="{SPRINT}s"></i>
    </div>
    <p class="run" class:shown={words > 1}><b>{words}</b> parole di fila</p>
  </header>

  <h1 class="unseen">{stop.name}</h1>
  <div class="reading">
    <div class="window" lang="it" aria-hidden="true"><div class="sheet" bind:this={sheet}></div></div>
    <p class="unseen" id="text" lang="it">{stop.lines.join(" ")}</p>
    <textarea
      aria-label="Scrivi qui il testo"
      aria-describedby="text"
      autocapitalize="off"
      autocomplete="off"
      autocorrect="off"
      spellcheck="false"
      {@attach start}
    ></textarea>
    <p class="lost">Clicca qui per continuare</p>
  </div>

  <p class="note" aria-live="polite">{note}</p>
  <p class="unseen" aria-live="polite">{wanted === undefined ? "" : `${wanted === " " ? "Spazio" : wanted}: ${directions(wanted)}`}</p>
  <div class="guide"><Hands {known} {wanted} {slipped} /></div>
</main>

<style>
  .lesson {
    /* The hands, the letters already typed. */
    --hand: light-dark(
      color-mix(in oklab, var(--ground), var(--shade) 21%),
      color-mix(in oklab, var(--ground), white 30%)
    );
    --typed: color-mix(in oklab, var(--ink), var(--ground) 38%);
    --type: clamp(2rem, min(3.1vw, 5.5svh), 4rem);
    --row: 1.64;

    display: grid;
    grid-template-rows: auto auto auto minmax(16rem, 1fr);
    min-height: var(--height);
    padding: 0 var(--margin);
  }

  header {
    display: grid;
    grid-template-columns: 1fr minmax(0, 52rem) 1fr;
    gap: 2.5rem;
    align-items: center;
    min-height: calc(88 * var(--d));
  }

  header button {
    justify-self: start;
    text-decoration: underline 1px;
    text-underline-offset: 0.25em;
  }

  header button:hover {
    text-decoration-thickness: 2px;
  }

  .bar i {
    transition: transform 200ms ease-out;
  }

  /* The time that is left. */
  .sprint i {
    background: var(--go);
    transform: none;
  }

  .sprint.begun i {
    animation: run-out var(--time) linear forwards;
  }

  @keyframes run-out {
    to {
      transform: translateX(-100%);
    }
  }

  .run {
    visibility: hidden;
    text-align: right;
  }

  .run.shown {
    visibility: visible;
  }

  .run b {
    font-size: 1.9rem;
    font-weight: 800;
    line-height: 1;
  }

  .reading {
    position: relative;
    width: fit-content;
    max-width: min(calc(26.4 * var(--type)), 100%);
    margin: calc(20 * var(--d)) auto 0;
    font-size: var(--type);
    line-height: var(--row);
  }

  .window {
    overflow: clip;
    overflow-clip-margin: 0.1em;
    height: calc(3 * var(--row) * var(--type));
  }

  .sheet {
    position: relative;
    white-space: pre-wrap;
    font-kerning: none;
    font-variant-ligatures: none;
    transition: transform 160ms ease-out;
  }

  .sheet :global(p) {
    text-wrap: wrap;
  }

  /* Every letter has a box of its own from the start: Chrome would make one, with a
     layout, each time a letter gets a background. */
  .sheet :global(span) {
    padding-block: 0.06em 0.1em;
  }

  .sheet :global(.done) {
    color: var(--typed);
  }

  .sheet :global(.wrong) {
    color: var(--wrong);
    text-decoration: underline 0.11em;
    text-underline-offset: 0.18em;
    text-decoration-skip-ink: none;
  }

  /* A colour behind the letter: it takes no room, so nothing moves. */
  .sheet :global(.now) {
    border-radius: 0.14em;
    background: var(--go);
    color: var(--on-go);
  }

  textarea {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    opacity: 0;
    resize: none;
  }

  .lost {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
    background: color-mix(in srgb, var(--ground), transparent 12%);
    font-size: 1.625rem;
    font-weight: 700;
    pointer-events: none;
  }

  textarea:focus + .lost {
    visibility: hidden;
  }

  .note {
    min-height: 1.75rem;
    margin: calc(14 * var(--d)) auto calc(10 * var(--d));
    font-size: 1.375rem;
    line-height: 1.75rem;
    text-align: center;
  }

  .guide {
    position: relative;
  }

  @media (max-width: 860px) {
    header {
      grid-template-columns: auto minmax(0, 1fr);
      gap: 1rem;
    }

    .run {
      display: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .sheet,
    .bar i {
      transition: none;
    }
  }
</style>
