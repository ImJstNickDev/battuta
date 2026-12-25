<script lang="ts">
  import { worn } from "./worn.svelte";

  interface Props {
    /** Beats a minute: the faster it goes, the lower the weight stands. */
    tempo: number;
    /** It swings a few times, then it rests. */
    beating?: boolean;
    /** Another look than the one that is worn. */
    look?: string | undefined;
  }

  const { tempo, beating = false, look = worn.metronome }: Props = $props();

  // A real metronome goes from 40 to 208.
  const weight = $derived((46 * (tempo - 40)) / 168);
  // What moves by itself rests within five seconds, also at a slow beat. There and back.
  const swings = $derived(Math.min(8, 2 * Math.max(1, Math.floor(tempo / 24))));
</script>

<!-- It stands on the middle of its lower edge, and it is as tall as `--tall`. -->
<svg viewBox="-42 -108 84 108" style:--beat="{60 / tempo}s" style:--swings={swings} aria-hidden="true">
  {#if look === "plain"}
    <path class="case" d="M-20-88H20L38 0H-38z" />
    <path class="window" d="M-11-76H11L20-26H-20z" />
    <g class="arm" class:beating>
      <path d="M-3-20V-108H3V-20z" />
      <path d="M-13-103H13L9-83H-9z" transform="translate(0 {weight})" />
    </g>
    <path class="case" d="M-34-26H34L42 0H-42z" />
  {:else}
    <!-- The weight has no place on these: they only beat. -->
    <use href="/looks/{look}.svg#stand" />
    <use
      class="arm"
      class:beating
      class:hanging={look === "metronome.pendulum"}
      href="/looks/{look}.svg#arm"
    />
  {/if}
</svg>

<style>
  svg {
    display: block;
    height: var(--tall);
    overflow: visible;
    /* Petrol for the files, which can only inherit. */
    color: var(--you);
  }

  .case {
    fill: currentColor;
  }

  .window {
    fill: var(--ground);
  }

  .arm {
    fill: var(--ink);
    transform: rotate(19deg);
    transform-origin: 0 -20px;
  }

  .hanging {
    transform-origin: 0 -96px;
  }

  .beating {
    animation: swing var(--beat) ease-in-out var(--swings) alternate;
  }

  @keyframes swing {
    to {
      transform: rotate(-19deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .beating {
      animation: none;
    }
  }
</style>
