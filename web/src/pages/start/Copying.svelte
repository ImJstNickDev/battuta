<script lang="ts">
  import { begin, type Typed } from "../../engine/session";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { TextPage } from "../lesson/text";
  import You from "../lesson/You.svelte";

  const { text, ondone }: { text: string; ondone: (typed: Typed) => void } = $props();

  let field: HTMLTextAreaElement;
  let frame: HTMLElement;
  let later: HTMLElement;
  let lit: HTMLElement;
  let typed: HTMLElement;
  let gap: HTMLElement;
  let jumps: SVGElement;
  let ball = $state<HTMLElement>();

  /** Mistakes do not stop anybody here: it is about how somebody types already. */
  $effect(() => {
    if (!ball) return;
    const session = begin(field, {
      lines: [text],
      manner: "flow",
      page: new TextPage({ frame, later, lit, typed, ball, gap, jumps }, [text]),
      fresh: new Set(),
      patience: Number.POSITIVE_INFINITY,
      onneed() {},
      onfinish: ondone,
    });
    field.focus({ preventScroll: true });
    return session.stop;
  });
</script>

<!-- A text as in a lesson, with nothing around it. -->
<div class="reading" bind:this={frame}>
  <div class="rows" lang={app.settings.language} aria-hidden="true">
    <div class="window next"><div class="sheet" bind:this={later}></div></div>
    <div class="window light"><div class="sheet" bind:this={lit}></div></div>
    <div class="window dark"><div class="sheet" bind:this={typed}></div></div>
    <i class="gap" bind:this={gap}></i>
    <svg class="jumps" bind:this={jumps}></svg>
    <You bind:ball />
  </div>
  <p class="unseen" id="line" lang={app.settings.language}>{text}</p>
  <textarea
    aria-label={m.start_line_here()}
    aria-describedby="line"
    autocapitalize="off"
    autocomplete="off"
    autocorrect="off"
    spellcheck="false"
    bind:this={field}
  ></textarea>
  <p class="lost">{m.start_line_lost()}</p>
</div>

<style>
  .reading {
    --type: clamp(1.75rem, calc(54 * var(--d)), 4.5rem);
    --strip: calc(1.9 * var(--type));
    --row: calc(2.45 * var(--type));
    --ball: calc(1.1 * var(--type));
    /* Rows to come that are in sight. */
    --ahead: 1;

    position: relative;
    margin: 0 calc(-1 * var(--margin));
    padding: calc(1.6 * var(--type)) var(--margin) 0;
    overflow-x: clip;
    font-size: var(--type);
    font-kerning: none;
    font-variant-ligatures: none;
  }

  @media (max-width: 39rem) {
    .reading {
      --ahead: 3;
    }
  }

  .rows {
    position: relative;
    height: calc(var(--strip) / 2 + (var(--ahead) + 0.5) * var(--row));
  }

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

  .sheet > :global(p) {
    text-wrap: balance;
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

  .light :global(.now) {
    color: var(--you-on-strike);
  }

  .light :global(.wrong) {
    color: var(--wrong-on-strike);
  }

  .dark :global(.wrong) {
    color: var(--wrong);
  }

  .sheet :global(:is(.wrong, .slipped)) {
    text-decoration: underline 0.1em;
    text-underline-offset: 0.2em;
    text-decoration-skip-ink: none;
  }

  .dark :global(.slipped) {
    text-decoration-color: var(--wrong);
  }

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

  .jumps :global(:is(g:not(.on), .stumbled)) {
    visibility: hidden;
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

  @media (prefers-reduced-motion: reduce) {
    .sheet {
      transition: none;
    }

    .jumps {
      display: none;
    }
  }
</style>
