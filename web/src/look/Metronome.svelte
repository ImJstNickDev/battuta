<script lang="ts">
  interface Props {
    /** Beats a minute: the faster it goes, the lower the weight stands. */
    tempo: number;
    /** It swings a few times, then it rests. */
    beating?: boolean;
  }

  const { tempo, beating = false }: Props = $props();

  // A real metronome goes from 40 to 208.
  const weight = $derived((46 * (tempo - 40)) / 168);
</script>

<!-- It stands on the middle of its lower edge, and it is as tall as `--tall`. -->
<svg viewBox="-42 -108 84 108" style:--beat="{60 / tempo}s" aria-hidden="true">
  <path class="case" d="M-20-88H20L38 0H-38z" />
  <path class="window" d="M-11-76H11L20-26H-20z" />
  <g class="arm" class:beating>
    <path d="M-3-20V-108H3V-20z" />
    <path d="M-13-103H13L9-83H-9z" transform="translate(0 {weight})" />
  </g>
  <path class="case" d="M-34-26H34L42 0H-42z" />
</svg>

<style>
  svg {
    display: block;
    height: var(--tall);
    overflow: visible;
  }

  .case {
    fill: var(--you);
  }

  .window {
    fill: var(--ground);
  }

  .arm {
    fill: var(--ink);
    transform: rotate(19deg);
    transform-origin: 0 -20px;
  }

  .beating {
    animation: swing var(--beat) ease-in-out 8 alternate;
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
