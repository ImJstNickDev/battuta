<script lang="ts">
  import Upright from "./Upright.svelte";

  interface Props {
    label: string;
    onpress: () => void;
    /** Milliseconds without listening: one more space may be the habit after the last word. */
    deaf?: number;
  }

  const { label, onpress, deaf = 0 }: Props = $props();

  const born = performance.now();
  let down = $state(false);

  function onkeydown(event: KeyboardEvent): void {
    if (event.key !== " " || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    // There the space bar already presses what has the focus.
    if (event.target instanceof Element && event.target.closest("form, button")) return;
    event.preventDefault();
    if (event.timeStamp - born > deaf) down = true;
  }

  function onkeyup(event: KeyboardEvent): void {
    if (event.key !== " " || !down) return;
    down = false;
    onpress();
  }
</script>

<svelte:window {onkeydown} {onkeyup} />

<!-- The one thing to press on a page: it is the space bar. It stands in a box that leans. -->
<button type="button" class:down onclick={onpress}><span><Upright text={label} /></span></button>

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
    transition: scale 90ms;
  }

  button:hover {
    background: #004b54;
  }

  button:active,
  .down {
    background: #003a42;
    scale: 0.97;
  }

  @media (forced-colors: active) {
    button {
      background: ButtonFace;
      color: ButtonText;
      outline: 2px solid ButtonText;
    }
  }
</style>
