<script lang="ts">
  import type { Learner } from "../data/learner";
  import type { Run } from "../data/run";
  import { begin, type Slip } from "../data/session";
  import { aboutSlip } from "../data/slip";
  import Guide from "./Guide.svelte";
  import { InksPage } from "./page";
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
      page: new InksPage(host, cells),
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

<main class="inks sheet">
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
  <Guide {learner} {needed} {fresh} {lesson} {note} />
</main>

<style>
  .sheet {
    justify-content: center;
    grid-template-columns: var(--column);
  }

  .typing {
    position: relative;
  }

  .text {
    white-space: pre-wrap;
  }

  /* When the page scrolls to a line, it shows also the one before and the one after. */
  .text :global(span) {
    scroll-margin-block: 1.7em;
  }

  .text :global(.done) {
    color: var(--typed);
  }

  .text :global(i),
  .text :global(b) {
    position: absolute;
    inset: 0 auto auto;
  }

  /* One size for every letter: under an "i" a narrower bar would be a dot. */
  .text :global(.caret) {
    width: 0.56em;
    height: 0.22em;
    margin: 1.27em 0 0 -0.28em;
    background: var(--ink);
    clip-path: inset(0 0 0.08em);
    will-change: transform;
  }

  /* A new outline is only painted again: it moves nothing. */
  .text :global(.caret.tray) {
    clip-path: polygon(
      0 0,
      0.08em 0,
      0.08em 0.14em,
      0.48em 0.14em,
      0.48em 0,
      100% 0,
      100% 100%,
      0 100%
    );
  }

  .text :global(.misprint) {
    width: 2em;
    margin: 1.94em 0 0 -1em;
    text-align: center;
  }

  .text :global(.misprint.tray)::after {
    display: block;
    width: 0.8em;
    height: 0.3em;
    margin: 0.35em auto 0;
    border: solid;
    border-width: 0 0.12em 0.12em;
    content: "";
  }

  /* Taken back: the caret is there now. */
  .text :global(.waiting) {
    visibility: hidden;
  }

  .text :global(.settled) {
    width: 0.4em;
    height: 0.045em;
    margin: 1.32em 0 0 -0.2em;
    overflow: hidden;
    background: var(--typed);
    color: transparent;
  }

  .lost {
    color: var(--ink);
    font-weight: 600;
  }

  .sheet:has(textarea:focus) .lost {
    visibility: hidden;
  }

  .sheet:not(:has(textarea:focus)) :global(.caret) {
    background: var(--line);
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
</style>
