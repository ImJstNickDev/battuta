<script lang="ts">
  interface Props {
    /** How much is behind, from 0 to 1. */
    share?: number;
    /** With a time instead, it fills by the clock once it has `begun`. */
    seconds?: number;
    begun?: boolean;
    /** The clock stands still. */
    paused?: boolean;
  }

  const { share = 0, seconds = 0, begun = false, paused = false }: Props = $props();
</script>

<!-- How much of the stop is behind. -->
<div class="bar" class:clock={seconds > 0 && begun} class:paused style:--time="{seconds}s" aria-hidden="true">
  <i style:transform="translateX({100 * share - 100}%)"></i>
</div>

<style>
  .bar {
    --thick: 0.75rem;
  }

  i {
    transition: transform 240ms ease-out;
  }

  .clock i {
    animation: pass var(--time) linear forwards;
  }

  .paused i {
    animation-play-state: paused;
  }

  @keyframes pass {
    to {
      transform: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    i {
      transition: none;
    }
  }
</style>
