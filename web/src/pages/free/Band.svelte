<script lang="ts">
  import type { Snippet } from "svelte";
  import Ball from "../../look/Ball.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import { m } from "../../paraglide/messages";

  interface Props {
    /** What the space bar does. Nothing where nobody can type. */
    label: string;
    onpress: () => void;
    children: Snippet;
  }

  const { label, onpress, children }: Props = $props();
</script>

<!-- The white line that is typed in the lessons, with the ball on it. -->
<div class="band">
  <div class="words">{@render children()}</div>
  {#if label}<div class="go"><SpaceBar {label} {onpress} /></div>{:else}<p class="touch">{m.path_touch()}</p>{/if}
  <div class="ball"><Ball x={0} y={0} /></div>
</div>

<style>
  .band {
    position: relative;
    z-index: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0 2rem;
    align-items: center;
    color: var(--on-strike);
  }

  .words {
    display: grid;
    flex: 1 1 18rem;
    align-content: center;
    min-width: 0;
    min-height: calc(150 * var(--d));
    overflow-wrap: anywhere;
  }

  .words :global(h2) {
    font-family: var(--titles);
    font-size: max(1.75rem, calc(48 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.05;
  }

  /* It begins outside the window, however tall it is. */
  .band::before {
    position: absolute;
    z-index: -1;
    inset: 0 0 0 calc(-1 * var(--margin) - 12rem);
    background: var(--strike);
    content: "";
    transform: skewX(var(--lean));
  }

  .go {
    flex: 0 1 max(17rem, calc(420 * var(--d)));
    margin-right: calc(60 * var(--d));
    transform: skewX(var(--lean));
  }

  .ball {
    position: absolute;
    top: 0;
    right: calc(270 * var(--d));
    height: 0;
  }

  @media (max-width: 700px) {
    /* The ball has no empty place above the words of the line before. */
    .band {
      margin-top: calc(84 * var(--d));
      padding: 0.75rem 0 1rem;
    }

    .words {
      flex-basis: 100%;
      min-height: 0;
      /* The end of the band leans away from the words. */
      padding: 0 3.5rem 0.75rem 0;
    }

    .go {
      margin-left: 1.5rem;
    }

    .ball {
      right: 22%;
    }
  }

  @media (forced-colors: active) {
    .band::before {
      outline: 2px solid CanvasText;
    }
  }
</style>
