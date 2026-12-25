<script lang="ts">
  interface Props {
    /** Where it touches, from the left end of the ground line of its box. */
    x: number;
    y: number;
    /** Beats a minute: it bounces four times, then it rests. */
    tempo?: number;
    /** What the stop has given: once `grown`, the ball carries it. */
    points?: number;
    grown?: boolean;
    /** The word under the points. */
    unit?: string;
  }

  const { x, y, tempo = 0, points = 0, grown = false, unit = "" }: Props = $props();
</script>

<!-- You: it climbs the stairs, follows the letters, and gives the five. -->
<span
  class="ball"
  class:waiting={tempo > 0}
  class:grown
  style:transform="translate({x}px, {y}px)"
  style:--beat="{60 / Math.max(1, tempo)}s"
  aria-hidden="true"
  ><i></i>{#if points > 0}<b>+{points}<small>{unit}</small></b>{/if}</span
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

  .grown i {
    transform: scale(1.78);
    transition: transform 320ms cubic-bezier(0.2, 1.5, 0.4, 1);
  }

  /* As large as the ball once it has grown. */
  b {
    position: absolute;
    bottom: 0;
    left: 50%;
    display: grid;
    place-content: center;
    width: calc(1.78 * var(--size));
    height: calc(1.78 * var(--size));
    color: var(--on-you);
    font-size: calc(0.6 * var(--size));
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 0.95;
    text-align: center;
    opacity: 0;
    transform: translateX(-50%);
  }

  small {
    font-size: 0.45em;
    letter-spacing: 0;
  }

  .grown b {
    opacity: 1;
    transition: opacity 120ms 120ms;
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

    .grown :is(i, b) {
      transition: none;
    }
  }
</style>
