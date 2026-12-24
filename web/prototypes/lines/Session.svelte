<script lang="ts">
  import { directions } from "../data/keyboard";
  import type { Learner } from "../data/learner";
  import type { Run } from "../data/run";
  import { begin } from "../data/session";
  import Keyboard from "./Keyboard.svelte";
  import { LinesPage } from "./page";
  import "./theme.css";

  interface Props {
    learner: Learner;
    lines: readonly string[];
    fresh: ReadonlySet<string>;
    onfinish: (run: Run) => void;
    onleave: () => void;
  }

  const { learner, lines, fresh, onfinish, onleave }: Props = $props();

  let host: HTMLElement;
  let needed = $state<string>();
  // The very first lessons keep the whole guide on the page.
  const lesson = $derived(learner.letters.size === 0);

  function start(field: HTMLTextAreaElement) {
    const cells = lines.map((line, index) =>
      Array.from(index < lines.length - 1 ? `${line} ` : line),
    );
    const stop = begin(field, {
      lines,
      page: new LinesPage(host, cells),
      fresh,
      patience: Math.max(700, 2.5 * learner.pace),
      onneed: (character) => (needed = character),
      onfinish,
    });
    field.focus();
    return stop;
  }
</script>

<main class="lines session">
  <div class="column">
    <p class="status small soft">
      <button type="button" class="action" onclick={onleave}>Esc per uscire</button>
      <span class="lost">Clicca sul testo per continuare</span>
      <span>{lesson ? "Le prime parole" : "Testo mai visto"}, pagina 1 di 4</span>
    </p>
    <div class="typing">
      <div class="page" lang="it" aria-hidden="true" bind:this={host}></div>
      <p class="unseen" id="text" lang="it">{lines.join(" ")}</p>
      <textarea
        aria-label="Scrivi qui il testo"
        aria-describedby="text"
        autocapitalize="off"
        autocomplete="off"
        autocorrect="off"
        spellcheck="false"
        {@attach start}
      ></textarea>
    </div>
  </div>
  <div class="help" class:shown={lesson || needed !== undefined}>
    <Keyboard
      {learner}
      guide
      marked={needed === undefined ? [] : [needed]}
      printed={lesson ? learner.today : []}
    />
    <p class="words" aria-live="polite">
      {#if needed !== undefined}
        <strong>{needed === " " ? "Spazio" : needed}</strong>
        {directions(needed)}
      {:else if lesson}
        Appoggia gli indici sui due tasti col rilievo: f e j.
      {/if}
    </p>
  </div>
</main>

<style>
  .session {
    /* 34 px at 1280 x 665 and 48 px at 1920 x 945. */
    --type: clamp(1.5rem, min(2.75vw, 5.05svh), 3.25rem);
    --column: min(calc(28.4 * var(--type)), 100vw - 2 * var(--margin));

    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    height: var(--height);
  }

  .column {
    width: var(--column);
    margin: 0 auto;
  }

  .status {
    display: flex;
    gap: 1.5rem;
    justify-content: space-between;
    padding: 1.125rem 0 0.875rem;
  }

  .typing {
    position: relative;
  }

  .page {
    --stroke: max(3px, 0.12em);

    position: relative;
    font-size: var(--type);
    line-height: 1.78;
    white-space: pre-wrap;
    font-kerning: none;
    font-variant-ligatures: none;
  }

  .page :global(p) {
    position: relative;
    width: fit-content;
  }

  .page :global(.done > *),
  .page :global(span.done) {
    color: var(--soft);
  }

  /* The caret: only its end moves, the rest of the line is outside the window. */
  .page :global(.line) {
    position: absolute;
    z-index: 1;
    top: calc(0.42 * var(--type));
    right: 100%;
    width: 200vw;
    height: calc(1.24 * var(--type));
    /* Two pixels wide: one on each side of the border between two letters. */
    margin-right: -1px;
    border: solid var(--today);
    border-width: 0 max(2px, 0.06em) var(--stroke) 0;
    border-bottom-right-radius: 0.24em;
    will-change: transform;
  }

  /* What is left under a finished line. */
  .page :global(p.done)::before {
    position: absolute;
    /* Where the caret line ran. */
    bottom: calc(-0.03em - 1px);
    /* The space at the end is not shown. */
    right: 0.25em;
    width: 200vw;
    height: 2px;
    background: var(--rest);
    content: "";
  }

  .page :global(span.wrong) {
    background: var(--ink);
    color: var(--ground);
  }

  .page :global(b) {
    display: flex;
    position: absolute;
    z-index: 2;
    top: calc(1.52 * var(--type));
    left: 0;
    justify-content: center;
    font-size: 0.56em;
    font-weight: 700;
    line-height: 1;
  }

  /* The line stops under a mistake, and the letter that was typed takes its place. */
  .page :global(b.cut) {
    padding: 0 0.12em;
    margin-left: -0.12em;
    background: var(--ground);
    box-sizing: content-box;
    height: calc(0.3 * var(--type));
    align-items: center;
  }

  .page :global(b.blank)::after {
    width: 0.6em;
    height: 0.2em;
    border: solid;
    border-width: 0 0.1em 0.1em;
    content: "";
  }

  .page :global(b.joint) {
    top: calc(1.48 * var(--type));
    height: calc(0.34 * var(--type));
    color: transparent;
  }

  .page :global(b.joint)::after {
    position: absolute;
    inset: 0 auto 0 50%;
    width: 3px;
    background: var(--ink);
    content: "";
  }

  .lost {
    color: var(--ink);
    font-weight: 600;
  }

  .session:has(textarea:focus) .lost {
    visibility: hidden;
  }

  .session:not(:has(textarea:focus)) :global(.line) {
    border-color: var(--rest);
  }

  textarea {
    position: absolute;
    z-index: 3;
    inset: 0;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    opacity: 0;
    resize: none;
  }

  .help {
    display: grid;
    grid-template-rows: minmax(0, 22rem) auto;
    align-content: center;
    visibility: hidden;
    min-height: 0;
    padding: 1rem 0;
  }

  .shown {
    visibility: visible;
  }

  @media (max-width: 700px) {
    .session {
      grid-template-rows: auto auto;
      height: auto;
      min-height: var(--height);
    }

    .help {
      grid-template-rows: auto auto;
    }
  }

  .words {
    width: var(--column);
    margin: 0 auto;
  }

  strong {
    margin-right: 0.5em;
    font-size: 1.3em;
    font-weight: 700;
  }
</style>
