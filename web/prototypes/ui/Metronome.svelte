<script lang="ts">
  import { rounded } from "./shapes";

  interface Props {
    /** Height in design pixels. */
    size: number;
    /** Beats a minute: the faster it goes, the lower the weight stands. */
    tempo: number;
    /** It swings a few times, then it rests. */
    beating?: boolean;
  }

  const { size, tempo, beating = false }: Props = $props();

  // A real metronome goes from 40 to 208.
  const weight = $derived(-94 + (46 * (tempo - 40)) / 168);

  const BODY = rounded([[-21, -88], [21, -88], [37, 0], [-37, 0]], 11);
  const WINDOW = rounded([[-12, -76], [12, -76], [21, -27], [-21, -27]], 5);
  const BASE = rounded([[-37, -23], [37, -23], [42, 0], [-42, 0]], 8);
  const WEIGHT = rounded([[-13, -9], [13, -9], [9, 11], [-9, 11]], 4);
</script>

<svg
  class="metronome"
  viewBox="-50 -112 100 112"
  style:height="calc({size} * var(--d))"
  style:--beat="{60 / tempo}s"
  aria-hidden="true"
>
  <path class="body" d={BODY} />
  <path class="window" d={WINDOW} />
  <g class="arm" class:beating>
    <path class="rod" d="M0 -20V-108" />
    <path class="weight" d={WEIGHT} transform="translate(0 {weight})" />
  </g>
  <path class="body" d={BASE} />
</svg>

<style>
  .metronome {
    display: block;
    aspect-ratio: 100 / 112;
    overflow: visible;
  }

  .body {
    fill: var(--case, var(--mine));
  }

  .window {
    fill: var(--window, var(--key));
  }

  .rod {
    stroke: var(--rod, var(--ink));
    stroke-width: 6;
    stroke-linecap: round;
  }

  .weight {
    fill: var(--rod, var(--ink));
  }

  .arm {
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
