<script lang="ts">
  import { m } from "../../paraglide/messages";

  const { shown }: { shown: boolean } = $props();
</script>

<!-- The keys do not arrive here any more, and this says how to go on. It stands on the row to type,
     as a row of its own: `--at` from the top of its box, `--tall`. -->
<p class:shown><b>{m.lesson_lost()}</b></p>

<style>
  p {
    position: absolute;
    z-index: 6;
    inset: 0;
    visibility: hidden;
    padding-top: var(--at);
    background: color-mix(in srgb, var(--ground), transparent 12%);
    font:
      700 max(1.375rem, calc(32 * var(--d))) "Atkinson Next",
      sans-serif;
    pointer-events: none;
  }

  .shown {
    visibility: visible;
  }

  /* There the space bar leaves: nothing else may promise what it does. */
  :global(main:has(button:focus)) p {
    visibility: hidden;
  }

  b {
    display: grid;
    align-content: center;
    min-height: var(--tall);
    padding: 0.25em var(--margin) 0.25em var(--from, var(--margin));
    background: var(--done);
    color: var(--on-done);
  }
</style>
