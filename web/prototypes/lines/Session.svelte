<script lang="ts">
  import { directions } from "../data/keyboard";
  import type { Learner } from "../data/learner";
  import type { Run } from "../data/run";
  import { begin, type Slip } from "../data/session";
  import { aboutSlip } from "../data/slip";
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
  let begun = $state(false);
  let slip = $state.raw<Slip>();
  // The very first lessons say where the hands go, and what to do after a mistake.
  const lesson = $derived(learner.letters.size === 0);
  const note = $derived.by(() => {
    if (!lesson) return "";
    if (slip) return aboutSlip(slip);
    if (begun) return "";
    return "Appoggia gli indici sui due tasti col rilievo, f e j. Poi guarda qui, non i tasti.";
  });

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
      onbegin: () => (begun = true),
      onslip: (first) => (slip = first),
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
  <!-- While a page has new letters the drawing never leaves: only the marked key changes. -->
  <div class="help" class:shown={fresh.size > 0 || needed !== undefined}>
    <div class="words" aria-live="polite">
      <p>
        {#if needed !== undefined}<strong>{needed === " " ? "spazio" : needed}</strong>{directions(needed)}{/if}
      </p>
      <p class="soft">{note}</p>
    </div>
    <Keyboard
      {learner}
      guide
      marked={needed === undefined ? [] : [needed]}
      printed={fresh}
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
    /* Where the line runs, below the descenders. */
    --level: 1.49em;

    white-space: pre-wrap;
  }

  .text :global(p) {
    width: max-content;
    max-width: 100%;
    background: linear-gradient(var(--soft) 0 0) 0 calc(var(--level) + var(--stroke) / 2) / 0 2px
      no-repeat;
  }

  /* What was typed keeps a thin line: it holds the marks of its row. */
  .text :global(p.typed) {
    background-size: 100% 2px;
  }

  /* When the page scrolls to a line, it shows also the one before and the one after. */
  .text :global(span) {
    scroll-margin-block: 1.7em;
  }

  .text :global(.done) {
    color: var(--soft);
  }

  /* From the edge of the window to the letter to type. */
  .text :global(.line) {
    position: absolute;
    z-index: 1;
    top: calc(var(--level) - 0.28em);
    right: 100%;
    width: 200vw;
    height: var(--stroke);
    background: var(--ink);
    will-change: transform;
  }

  /* Under the letter, in the colour that says "now". */
  .text :global(.under),
  .text :global(.turn) {
    --now: var(--today);

    z-index: 3;
  }

  .text :global(.under) {
    right: auto;
    background: var(--now);
    left: 0;
    width: 100px;
    transform-origin: 0 0;
  }

  .text :global(.turn) {
    --rise: 0.34em;

    top: calc(var(--level) - 0.28em + var(--stroke) - var(--rise));
    /* Never wider than an i. */
    width: 0.22em;
    height: var(--rise);
    border-bottom-right-radius: 0.22em;
    background: none;
    /* Not a border: its thickness would be rounded down, and leave a step. */
    box-shadow: inset calc(-1 * max(3px, 0.085em)) calc(-1 * var(--stroke)) 0 0 var(--now);
  }

  .text :global(b) {
    position: absolute;
    z-index: 2;
    top: 0;
    left: 0;
  }

  /* The line stops under a mistake, and the letter that was typed takes its place. */
  .text :global(b.cut) {
    font-size: 0.56em;
    font-weight: 700;
    line-height: 1;
    min-width: 1em;
    height: 1em;
    padding: 0 0.12em;
    margin: calc(1.02 * var(--type)) 0 0;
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
    width: 0.2em;
    height: 0.2em;
    margin: calc(var(--level) - 0.28em + var(--stroke) / 2 - 0.1em) 0 0 -0.1em;
    border-radius: 50%;
    background: var(--soft);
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
    --now: var(--rest);

    background-color: var(--rest);
  }

  .sheet:not(:has(textarea:focus)) :global(.turn) {
    background-color: transparent;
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
    /* In a very low window it goes on below the text, never over it. */
    align-content: safe center;
    visibility: hidden;
    min-height: 0;
    padding: 0.75rem 0 1rem;
  }

  .shown {
    visibility: visible;
  }

  /* As high with no words as with both lines: nothing moves around the text. */
  .words {
    min-height: 3.75rem;
  }

  @media (max-width: 780px) {
    .sheet {
      grid-template-rows: auto auto;
      height: auto;
      min-height: var(--height);
    }

    .help {
      grid-template-rows: auto auto;
    }

    .words {
      min-height: 6.5rem;
    }
  }

  strong {
    margin-right: 0.5em;
    font-size: 1.5em;
    font-weight: 700;
    line-height: 1;
  }
</style>
