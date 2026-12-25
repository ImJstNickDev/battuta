<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import { m } from "../../paraglide/messages";
  import type { Sheets } from "./text";
  import You from "./You.svelte";

  interface Props {
    /** For `TextPage`, which fills them and moves them. */
    parts?: Sheets | undefined;
    /** Of the text. */
    language: string;
    /** Its lines break where they are full, and not where it looks best. */
    code?: boolean;
    /** The ball does not jump: something else moves it. */
    flat?: boolean;
    /** Nothing of what is still to come. */
    memory?: boolean;
    /** Nor of the row to type. */
    veiled?: boolean;
    /** What else stands on the row to type. */
    children?: Snippet;
  }

  let {
    parts = $bindable(),
    language,
    code = false,
    flat = false,
    memory = false,
    veiled = false,
    children,
  }: Props = $props();

  let later: HTMLElement;
  let lit: HTMLElement;
  let typed: HTMLElement;
  let gap: HTMLElement;
  let jumps: SVGElement;
  let ball = $state<HTMLElement>();

  onMount(() => {
    if (ball) parts = { later, lit, typed, gap, jumps, ball };
  });
</script>

<!-- A text to type, with the ball on it. What is around says how large it is: `--type`, `--strip`,
     `--row` and `--ball`, and the rows to come that are in sight, `--ahead`. -->
<div class="rows" class:code class:flat class:memory class:veiled lang={language} aria-hidden="true">
  <div class="window next"><div class="sheet" bind:this={later}></div></div>
  <div class="window light"><div class="sheet" bind:this={lit}></div></div>
  <div class="window dark"><div class="sheet" bind:this={typed}></div></div>
  <i class="gap" bind:this={gap}><b>{m.hands_enter()}</b></i>
  <svg class="jumps" bind:this={jumps}></svg>
  {@render children?.()}
  <You bind:ball />
</div>

<style>
  .rows {
    position: relative;
    height: calc(var(--strip) / 2 + (min(var(--ahead), var(--rows, 9) - 1) + 0.5) * var(--row));
  }

  /* The three windows look on the same text, and each one shows its part. */
  .window {
    position: absolute;
    inset: 0;
    line-height: var(--row);
  }

  .sheet {
    position: relative;
    margin-top: calc((var(--strip) - var(--row)) / 2);
    white-space: pre-wrap;
    transition: transform 160ms ease-out;
  }

  .sheet :global(.away) {
    visibility: hidden;
  }

  .next {
    clip-path: inset(var(--strip) -100vw 0);
  }

  .light,
  .dark {
    bottom: auto;
    height: var(--strip);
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

  /* On a phone the lines break, and no word stays alone. */
  .sheet > :global(p) {
    text-wrap: balance;
  }

  .code .sheet > :global(p) {
    text-wrap: wrap;
  }

  /* The letter to type has the colour of the ball above it, and of its key. */
  .light :global(.now) {
    color: var(--you-on-strike);
  }

  .light :global(.wrong) {
    color: var(--wrong-on-strike);
  }

  .dark :global(.wrong) {
    color: var(--wrong);
  }

  /* A letter that slipped keeps its line, right or wrong as it is now. */
  .sheet :global(:is(.wrong, .slipped)) {
    text-decoration: underline 0.1em;
    text-underline-offset: 0.2em;
    text-decoration-skip-ink: none;
  }

  .dark :global(.slipped) {
    text-decoration-color: var(--wrong);
  }

  /* From memory there is only what was typed, and the letter that was wrong. */
  .memory .next .sheet,
  .veiled .light .sheet,
  .veiled .light :global(.now) {
    color: transparent;
  }

  .veiled .light :global(.wrong) {
    color: var(--wrong-on-strike);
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

  /* Enter has its name, as on the key. */
  .gap b {
    position: absolute;
    bottom: 0.35em;
    left: 0.1em;
    visibility: hidden;
    color: var(--you-on-strike);
    font:
      700 0.45em "Atkinson Next",
      sans-serif;
  }

  .gap:global(.enter) b {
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

  .flat .jumps,
  .jumps :global(g:not(.on)),
  .jumps :global(.stumbled) {
    visibility: hidden;
  }

  @media (prefers-reduced-motion: reduce) {
    .sheet {
      transition: none;
    }

    .jumps {
      display: none;
    }
  }
</style>
