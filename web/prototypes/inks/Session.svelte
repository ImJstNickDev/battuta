<script lang="ts">
  import type { Learner } from "../data/learner";
  import type { Run } from "../data/run";
  import { begin } from "../data/session";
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
  // The very first lessons keep the whole guide on the page.
  const lesson = $derived(learner.letters.size === 0);

  function start(field: HTMLTextAreaElement) {
    const cells = lines.map((line, index) =>
      Array.from(index < lines.length - 1 ? `${line} ` : line),
    );
    const stop = begin(field, {
      lines,
      page: new InksPage(host, cells),
      fresh,
      patience: Math.max(700, 2.5 * learner.pace),
      onneed: (character) => (needed = character),
      onfinish,
    });
    field.focus();
    return stop;
  }
</script>

<main class="inks session">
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
    <Guide {learner} {needed} {lesson} />
  </div>
</main>

<style>
  .session {
    /* 35 px at 1280 x 665 and 50 px at 1920 x 945. */
    --type: clamp(1.5rem, min(2.9vw, 5.3svh), 3.5rem);

    display: grid;
    justify-content: center;
    min-height: var(--height);
  }

  .column {
    display: grid;
    grid-template-rows: auto auto minmax(min-content, 1fr);
    /* A line of sixty strikes. */
    width: min(calc(26.6 * var(--type)), 100vw - 2 * var(--margin));
  }

  .status {
    display: flex;
    gap: 1.5rem;
    justify-content: space-between;
    padding: 1.125rem 0 1.25rem;
  }

  .typing {
    position: relative;
  }

  .page {
    position: relative;
    font-size: var(--type);
    line-height: 1.7;
    white-space: pre-wrap;
    /* A letter that changes tone never moves its neighbours. */
    font-kerning: none;
    font-variant-ligatures: none;
  }

  .page :global(.done) {
    color: var(--typed);
  }

  .page :global(.caret),
  .page :global(b) {
    position: absolute;
    inset: calc(1.26 * var(--type)) auto auto 0;
    transform-origin: 0 0;
  }

  .page :global(.caret) {
    width: 1px;
    height: 0.1em;
    background: var(--ink);
    will-change: transform;
  }

  /* A mistake: the bar turns red and carries the letter that was typed. */
  .page :global(b) {
    display: flex;
    justify-content: center;
    padding-top: 0.06em;
    border-top: calc(0.09 * var(--type)) solid var(--red);
    color: var(--red);
    font-size: 0.56em;
    font-weight: 600;
    line-height: 1;
  }

  .page :global(b.blank)::after {
    width: 0.6em;
    height: 0.2em;
    margin-top: 0.4em;
    border: solid;
    border-width: 0 0.1em 0.1em;
    content: "";
  }

  /* Corrected: nothing is left to type again, so nothing red stays. */
  .page :global(b.settled) {
    border-top: calc(0.045 * var(--type)) solid var(--typed);
    color: transparent;
  }

  .page :global(b.settled)::after {
    content: none;
  }

  .lost {
    color: var(--ink);
    font-weight: 600;
  }

  .column:has(textarea:focus) .lost {
    visibility: hidden;
  }

  .column:not(:has(textarea:focus)) :global(.caret) {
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
