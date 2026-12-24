<script lang="ts">
  import type { Stop } from "../data/course";
  import type { Run } from "../data/score";
  import { begin, type Slip } from "../data/session";
  import { directions } from "../data/keyboard";
  import Hands from "./Hands.svelte";
  import { pop } from "./stairs";
  import { TextPage } from "./text";
  import Way from "./Way.svelte";
  import "./theme.css";

  interface Props {
    stop: Stop;
    ground: string;
    /** The letters already met: the others are not on the keys. */
    known: ReadonlySet<string>;
    /** The first page of all: it says where the hands go, and what a mistake is. */
    first: boolean;
    /** Milliseconds between two keys, as a rule. */
    pace: number;
    /** What the last stop has taught. */
    advice: string;
    onfinish: (run: Run) => void;
    onleave: () => void;
  }

  const { stop, ground, known, first, pace, advice, onfinish, onleave }: Props = $props();

  /** A sprint ends with its time, not with its text. */
  const SPRINT = 30;

  let later: HTMLElement;
  let lit: HTMLElement;
  let typed: HTMLElement;
  let ball: HTMLElement;
  let gap: HTMLElement;
  let jumps: SVGElement;

  let wanted = $state<string>();
  let begun = $state(false);
  let words = $state(0);
  let share = $state(0);
  let mistake = $state.raw<Slip>();
  const sprint = $derived(stop.kind === "sprint");
  const longest = $derived(Math.max(...stop.lines.map((line) => line.length)));

  const name = (character: string) => (character === " " ? "lo spazio" : `la ${character}`);
  const note = $derived.by(() => {
    if (first && mistake) {
      const missed = mistake.wanted === " " ? "dello spazio" : `della ${mistake.wanted}`;
      return `Hai premuto ${name(mistake.typed)} invece ${missed}. Niente di grave: vai avanti${mistake.next === " " ? " con lo spazio" : ""}.`;
    }
    if (first && !begun) return "Metti gli indici su F e J, i tasti con la lineetta in rilievo. Poi guarda la riga bianca, non le tue mani.";
    if (sprint && !begun) return "Trenta secondi un po’ più veloci del solito. Il tempo parte con la prima lettera.";
    if (stop.kind === "challenge" && !begun) return "Per passare servono 95 lettere giuste su 100. Vai con calma.";
    if (stop.kind === "exam" && !begun) return "Contano la velocità e le lettere giuste: ne servono 95 su 100.";
    return begun ? "" : advice;
  });

  /** What the drawing shows, for who listens. It waits for a pause: writing it takes a layout. */
  let spoken = $state("");
  $effect(() => {
    const next = wanted && `${wanted === " " ? "Spazio" : wanted}: ${directions(wanted)}`;
    const pause = setTimeout(() => (spoken = next ?? ""), 250);
    return () => clearTimeout(pause);
  });

  function start(field: HTMLTextAreaElement) {
    let ending: ReturnType<typeof setTimeout> | undefined;
    const session = begin(field, {
      lines: stop.lines,
      page: new TextPage({ later, lit, typed, ball, gap, jumps }, stop.lines),
      fresh: new Set(stop.fresh),
      patience: Math.max(900, 3 * pace),
      onneed: (character) => (wanted = character),
      onbegin() {
        begun = true;
        if (sprint) ending = setTimeout(() => session.finish(), SPRINT * 1000);
      },
      onslip: (slip) => (mistake ??= slip),
      onword(run, behind) {
        words = run;
        share = behind;
      },
      onfinish,
    });
    field.focus({ preventScroll: true });
    return () => {
      clearTimeout(ending);
      session.stop();
    };
  }
</script>

<main class="battuta lesson {ground}">
  <header>
    <button type="button" onclick={onleave}>Esc per uscire</button>
    <Way {share} seconds={sprint ? SPRINT : 0} {begun} />
    <p class="run" class:shown={words > 1}><b {@attach (number) => pop(number, words)}>{words}</b> <span>parole giuste<br />di fila</span></p>
  </header>

  <h1 class="unseen">{stop.name}</h1>
  <div class="reading" style:--longest={longest}>
    <div class="rows" lang="it" aria-hidden="true">
      <div class="window next"><div class="sheet" bind:this={later}></div></div>
      <div class="window light"><div class="sheet" bind:this={lit}></div></div>
      <div class="window dark"><div class="sheet" bind:this={typed}></div></div>
      <i class="gap" bind:this={gap}></i>
      <svg class="jumps" bind:this={jumps}></svg>
      <i class="ball" bind:this={ball}></i>
    </div>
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
  <p class="unseen" aria-live="polite">{spoken}</p>
  <div class="guide"><Hands {known} {wanted} /></div>
</main>

<style>
  .lesson {
    display: grid;
    grid-template-rows: auto auto auto minmax(15rem, 1fr);
    min-height: var(--height);
    padding: 0 var(--margin);
  }

  header {
    display: grid;
    grid-template-columns: minmax(max-content, 1fr) minmax(0, 40rem) minmax(max-content, 1fr);
    gap: 2.5rem;
    align-items: center;
    min-height: 4.5rem;
  }

  header button {
    justify-self: start;
    text-decoration: underline 1px;
    text-underline-offset: 0.25em;
  }

  header button:hover {
    text-decoration-thickness: 2px;
  }

  .run {
    display: flex;
    gap: 0.625rem;
    justify-content: end;
    align-items: center;
    visibility: hidden;
    line-height: 1.15;
  }

  .run.shown {
    visibility: visible;
  }

  .run b {
    /* Two digits: the line beside it does not move when the second comes. */
    min-width: 1.2em;
    text-align: right;
    font-size: 3.25rem;
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1;
    transform-origin: 100% 50%;
    will-change: transform;
  }

  .reading {
    /* The longest line fits in the window, if its letters stay big enough to read. */
    --type: clamp(
      1.75rem,
      min(calc(54 * var(--d)), calc((100vw - 2 * var(--margin)) / (0.465 * var(--longest)))),
      4.5rem
    );
    --band: calc(1.9 * var(--type));
    --row: calc(2.45 * var(--type));
    --ball: calc(1.1 * var(--type));

    position: relative;
    margin: 0 calc(-1 * var(--margin));
    padding: calc(2.3 * var(--type)) var(--margin) 0;
    font-size: var(--type);
    font-weight: 500;
    font-kerning: none;
    font-variant-ligatures: none;
  }

  .rows {
    position: relative;
    height: calc(var(--band) / 2 + 1.5 * var(--row));
  }

  /* The three windows look on the same text, and each one shows its part. */
  .window {
    position: absolute;
    inset: 0;
    line-height: var(--row);
  }

  .sheet {
    position: relative;
    white-space: pre-wrap;
    transition: transform 160ms ease-out;
  }

  .next {
    clip-path: inset(var(--band) -100vw 0);
  }

  .next .sheet,
  .light .sheet,
  .dark .sheet {
    margin-top: calc((var(--band) - var(--row)) / 2);
  }

  .light,
  .dark {
    bottom: auto;
    height: var(--band);
    clip-path: inset(0 -100vw);
  }

  .light::before,
  .dark::before {
    position: absolute;
    inset: 0 -100vw;
    background: var(--strike);
    content: "";
  }

  .light {
    color: var(--on-strike);
  }

  .dark {
    color: var(--on-done);
  }

  .dark::before {
    background: var(--done);
  }

  .sheet :global(p) {
    text-wrap: wrap;
  }

  /* The letter to type has the colour of the ball above it, and of its key. */
  .light :global(.now) {
    color: var(--you-on-strike);
  }

  .dark :global(.wrong) {
    color: var(--wrong);
  }

  .sheet :global(.wrong) {
    text-decoration: underline 0.1em;
    text-underline-offset: 0.2em;
    text-decoration-skip-ink: none;
  }

  /* Where the space goes, in the same colour. */
  .gap {
    position: absolute;
    top: calc(1.26 * var(--type));
    left: -0.2em;
    width: 0.4em;
    height: 0.12em;
    visibility: hidden;
    background: var(--you-on-strike);
  }

  .gap:global(.here) {
    visibility: visible;
  }

  .jumps {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 1px;
    overflow: visible;
    fill: none;
    stroke: var(--done);
    stroke-width: calc(0.125 * var(--type));
  }

  .jumps :global(.stumbled) {
    visibility: hidden;
  }

  .ball {
    position: absolute;
    top: calc(-1 * var(--ball));
    left: calc(var(--ball) / -2);
    width: var(--ball);
    height: var(--ball);
    border-radius: 50%;
    background: var(--you);
    transition: transform 90ms ease-out;
    will-change: transform;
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
    background: color-mix(in srgb, var(--ground), transparent 10%);
    font-size: 1.625rem;
    font-weight: 700;
    pointer-events: none;
  }

  textarea:focus + .lost {
    visibility: hidden;
  }

  .note {
    min-height: 1.75rem;
    margin: calc(10 * var(--d)) 0;
    font-size: max(1.125rem, calc(22 * var(--d)));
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
    .ball {
      transition: none;
    }

    .jumps {
      display: none;
    }
  }
</style>
