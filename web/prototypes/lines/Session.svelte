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
      help: lesson ? Infinity : 3,
      patience: Math.max(700, 2.5 * learner.pace),
      onneed: (character) => (needed = character),
      onfinish,
    });
    field.focus();
    return stop;
  }
</script>

<main class="lines sheet">
  <div class="column">
    <p class="status small soft">
      <button type="button" class="action" onclick={onleave}>Esc per uscire</button>
      <span class="lost">Clicca sul testo per continuare</span>
      <span>{learner.part}</span>
    </p>
    <div class="typing">
      <div class="text" lang="it" aria-hidden="true" bind:this={host}></div>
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
    <p class="words" aria-live="polite">
      {#if needed !== undefined}
        <strong>{needed === " " ? "spazio" : needed}</strong>
        {directions(needed)}
      {:else if lesson}
        Appoggia gli indici sui due tasti col rilievo: f e j.
      {/if}
    </p>
    <Keyboard
      {learner}
      guide
      marked={needed === undefined ? [] : [needed]}
      printed={lesson ? learner.today : []}
    />
  </div>
</main>

<style>
  .sheet {
    grid-template-rows: auto minmax(0, 1fr);
    height: var(--height);
  }

  .column,
  .words {
    width: var(--column);
    margin: 0 auto;
  }

  .typing {
    position: relative;
  }

  .text {
    --stroke: max(4px, 0.12em);

    white-space: pre-wrap;
  }

  /* When the page scrolls to a line, it shows also the one before and the one after. */
  .text :global(span) {
    scroll-margin-block: 1.7em;
  }

  .text :global(.done) {
    color: var(--soft);
  }

  /* The caret: only its end moves, the rest of the line is outside the window. */
  .text :global(.line) {
    position: absolute;
    z-index: 1;
    top: calc(0.4 * var(--type));
    right: 100%;
    width: 200vw;
    height: calc(1.26 * var(--type));
    margin-right: -1.5px;
    border: solid var(--ink);
    border-width: 0 max(3px, 0.08em) var(--stroke) 0;
    border-bottom-right-radius: 0.24em;
    will-change: transform;
  }

  .text :global(.turn) {
    z-index: 3;
    width: max(10px, 0.28em);
    /* A square end on the left: the line comes from there. */
    border-bottom-left-radius: 0;
  }

  .text :global(b) {
    position: absolute;
    z-index: 2;
    top: 0;
    left: 0;
  }

  /*
   * The line stops under a mistake, and the letter that was typed takes its place:
   * a little to the left, where the turn of the caret does not cover it.
   */
  .text :global(b.cut) {
    font-size: 0.56em;
    font-weight: 700;
    line-height: 1;
    min-width: 1em;
    padding: 0 0.12em;
    margin: calc(1.34 * var(--type)) 0 0 -0.24em;
    background: linear-gradient(var(--ground) 0 0) center 0.36em / 100% 0.36em no-repeat;
    text-align: center;
    translate: -50%;
  }

  .text :global(b.blank)::after {
    display: block;
    width: 0.8em;
    height: 0.3em;
    margin: 0.35em auto 0;
    border: solid;
    border-width: 0 0.12em 0.12em;
    content: "";
  }

  .text :global(b.waiting) {
    visibility: hidden;
  }

  .text :global(b.joint) {
    width: 0.32em;
    height: 0.32em;
    margin: calc(1.66em - var(--stroke) / 2 - 0.16em) 0 0 -0.16em;
    border-radius: 50%;
    background: var(--ink);
    overflow: hidden;
    color: transparent;
  }

  .lost {
    color: var(--ink);
    font-weight: 600;
  }

  .sheet:has(textarea:focus) .lost {
    visibility: hidden;
  }

  .sheet:not(:has(textarea:focus)) :global(.line) {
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
    grid-template-rows: auto minmax(0, 24rem);
    align-content: center;
    visibility: hidden;
    min-height: 0;
    padding: 1rem 0;
  }

  .shown {
    visibility: visible;
  }

  @media (max-width: 700px) {
    .sheet {
      grid-template-rows: auto auto;
      height: auto;
      min-height: var(--height);
    }

    .help {
      grid-template-rows: auto auto;
    }
  }

  strong {
    margin-right: 0.5em;
    font-size: 1.5em;
    font-weight: 700;
  }
</style>
