<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    onpress: () => void;
    children: Snippet;
    /** The key is down right now. */
    down?: boolean;
    /** Milliseconds without listening: one more space may be the habit after the last word. */
    deaf?: number;
  }

  let { onpress, children, down = $bindable(false), deaf = 0 }: Props = $props();

  const born = performance.now();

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

<!-- The only yellow thing to press on a page: it is the space bar. -->
<button type="button" class:down onclick={onpress}>{@render children()}</button>

<style>
  button {
    --depth: calc(10 * var(--d));

    display: grid;
    place-content: center;
    width: 100%;
    min-height: max(3.25rem, calc(72 * var(--d)));
    margin-bottom: var(--depth);
    border-radius: 14px;
    background: var(--go);
    box-shadow: 0 var(--depth) 0 var(--go-side);
    color: var(--on-go);
    font-size: 1.625rem;
    font-weight: 700;
    text-align: center;
  }

  button:active,
  .down {
    box-shadow: 0 2px 0 var(--go-side);
    translate: 0 calc(var(--depth) - 2px);
  }
</style>
