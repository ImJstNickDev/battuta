<script lang="ts">
  interface Props {
    /** Where it touches, from the left end of the ground line of its box. */
    x: number;
    y: number;
    /** Beats a minute: it bounces four times, then it rests. */
    tempo?: number;
  }

  const { x, y, tempo = 0 }: Props = $props();
</script>

<!-- You: it climbs the stairs, follows the letters, and gives the five. -->
<span
  class="ball"
  class:waiting={tempo > 0}
  style:transform="translate({x}px, {y}px)"
  style:--beat="{60 / Math.max(1, tempo)}s"
  aria-hidden="true"><i></i></span
>

<style>
  .ball {
    --size: calc(92 * var(--d));

    position: absolute;
    z-index: 2;
    bottom: 0;
    left: calc(var(--size) / -2);
    width: var(--size);
    height: var(--size);
    pointer-events: none;
  }

  i {
    display: block;
    width: 100%;
    height: 100%;
    border-radius: 50%;
    background: var(--you);
    transform-origin: 50% 100%;
  }

  .waiting i {
    animation: bounce var(--beat) 500ms 4;
  }

  @keyframes bounce {
    0%,
    100% {
      transform: scale(1.07, 0.92);
      animation-timing-function: cubic-bezier(0.2, 0.6, 0.4, 1);
    }

    50% {
      transform: translateY(-36%);
      animation-timing-function: cubic-bezier(0.6, 0, 0.8, 0.4);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .waiting i {
      animation: none;
    }
  }
</style>
