<script lang="ts">
  import { m } from "../paraglide/messages";
  import { keyboard } from "./keyboard.svelte";
  import Upright from "./Upright.svelte";

  interface Props {
    label: string;
    /** Not needed with `submit`: the form hears it. */
    onpress?: () => void;
    /** Milliseconds without a letter before it listens: whoever types on has not seen the page yet. */
    deaf?: number;
    /** Sends the form around it, also when Enter is pressed in a field. */
    submit?: boolean;
    /** Not in a leaning box: it leans by itself, and is as wide as its words. */
    alone?: boolean;
    /** The answer is on its way: pressing again does nothing. */
    busy?: boolean;
  }

  const {
    label,
    onpress = () => {},
    deaf = 0,
    submit = false,
    alone = false,
    busy = false,
  }: Props = $props();

  /** A choice that is on already has no use for it. */
  const BUSY = "button, input:not([type=radio]:checked), textarea, select, summary, a";
  /** Enter too: many people press it without reading. */
  const KEYS = new Set([" ", "Enter"]);
  /** A phone has no space bar to press, and its Enter may have another name. */
  const said = $derived(
    keyboard.here
      ? label
      : label.replace(m.app_press(), m.app_tap()).replace(m.app_press_enter(), m.app_tap()),
  );
  /** The page has come, or a letter was typed before it listened. */
  let last = performance.now();
  let button: HTMLButtonElement;
  let down = $state(false);

  function onkeydown(event: KeyboardEvent): void {
    const listens = event.timeStamp - last > deaf;
    if (!listens && !KEYS.has(event.key)) last = event.timeStamp;
    if (!KEYS.has(event.key) || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    // There the key already writes, or presses what has the focus.
    if (event.target instanceof Element && event.target.closest(BUSY)) return;
    event.preventDefault();
    if (listens) down = true;
  }

  function onkeyup(event: KeyboardEvent): void {
    if (!KEYS.has(event.key) || !down) return;
    down = false;
    button.click();
  }

  function onclick(event: MouseEvent): void {
    // A disabled button would lose the focus.
    if (busy) event.preventDefault();
    else onpress();
  }
</script>

<svelte:window {onkeydown} {onkeyup} />

<!-- The one thing to press on a page: it is the space bar. It stands in a box that leans. -->
<button
  bind:this={button}
  type={submit ? "submit" : "button"}
  class:down
  class:alone
  aria-disabled={busy || undefined}
  {onclick}
><span><Upright text={said} /></span></button>

<style>
  button {
    display: grid;
    place-content: center;
    width: 100%;
    min-height: max(3rem, calc(66 * var(--d)));
    padding: 0.375rem 1rem;
    background: var(--you-on-strike);
    color: #ffffff;
    font-size: max(1.125rem, calc(26 * var(--d)));
    font-weight: 700;
    line-height: 1.2;
    text-align: center;
    text-wrap: balance;
    transition: scale 90ms;
  }

  .alone {
    --tall: max(3rem, calc(66 * var(--d)));

    width: fit-content;
    max-width: calc(100% - var(--tall) * 5 / 12);
    /* Its first corner stands at the margin. */
    margin-left: calc(var(--tall) * 5 / 12);
    padding-inline: calc(36 * var(--d));
    /* It lies on the ground, where petrol is another one in the dark. */
    background: var(--you);
    color: var(--on-you);
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  button:hover {
    background: #004b54;
  }

  .alone:hover {
    background: color-mix(in oklab, var(--you), var(--ink) 25%);
  }

  button[aria-disabled] {
    background: #003a42;
    cursor: progress;
  }

  button:active,
  .down {
    background: #003a42;
    scale: 0.97;
  }

  .alone:is(.down, :active, [aria-disabled]) {
    background: color-mix(in oklab, var(--you), var(--ink) 40%);
  }

  @media (forced-colors: active) {
    button {
      background: ButtonFace;
      color: ButtonText;
      outline: 2px solid ButtonText;
    }
  }
</style>
