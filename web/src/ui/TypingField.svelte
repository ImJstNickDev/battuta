<script lang="ts">
  import { mount } from "../engine/mount";
  import { SpanSurface } from "../engine/surface";
  import { Typing } from "../engine/typing";
  import { m } from "../paraglide/messages";

  interface Props {
    text: string;
    lang: string;
    onfinish: (mistakes: number) => void;
  }

  const { text, lang, onfinish }: Props = $props();
  const id = $props.id();

  let page: HTMLElement;

  // Runs once per text. From here on Svelte is not involved until the end.
  function start(field: HTMLTextAreaElement) {
    const typing = new Typing(text);
    const surface = new SpanSurface(page, typing.cells);
    const stop = mount(field, typing, surface, () => onfinish(typing.mistakes));
    field.focus();
    return stop;
  }
</script>

<div class="typing">
  <p class="page" {lang} aria-hidden="true" bind:this={page}></p>
  <p class="unseen" {lang} id="{id}-text">{text}</p>
  <textarea
    aria-label={m.typing_label()}
    aria-describedby="{id}-text"
    autocapitalize="off"
    autocomplete="off"
    autocorrect="off"
    spellcheck="false"
    {@attach start}
  ></textarea>
  <p class="hint" aria-hidden="true">{m.typing_focus()}</p>
</div>

<style>
  .typing {
    position: relative;
  }

  .page {
    position: relative;
    margin: 0;
    font-size: 2rem;
    line-height: 1.6;
    white-space: pre-wrap;
    /* Letters never move when a neighbour changes. */
    font-kerning: none;
    font-variant-ligatures: none;
  }

  /* The engine creates these elements, so Svelte cannot see them. */
  .page :global(.right),
  .page :global(.corrected) {
    color: color-mix(in srgb, currentColor 70%, Canvas);
  }

  .page :global(.wrong) {
    color: light-dark(#9c000a, #ff8a75);
    text-decoration: underline 0.12em;
    text-underline-offset: 0.2em;
  }

  .page :global(.caret) {
    position: absolute;
    inset: 0 auto auto -1px;
    width: 2px;
    background: currentColor;
    will-change: transform;
  }

  .unseen {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  /* Covers the text, so a click anywhere on it brings the keyboard back. */
  textarea {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    opacity: 0;
    resize: none;
    cursor: text;
  }

  .hint {
    margin: 0.75rem 0 0;
  }

  .typing:has(textarea:focus) .hint {
    visibility: hidden;
  }

  .typing:not(:has(textarea:focus)) :global(.caret) {
    visibility: hidden;
  }
</style>
