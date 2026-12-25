<script lang="ts">
  import { getLocale } from "../paraglide/runtime";
  import Disc from "./Disc.svelte";
  import { worn } from "./worn.svelte";

  interface Props {
    /** Where it touches, from the left end of the ground line of its box. */
    x: number;
    y: number;
    /** Beats a minute: it bounces four times, then it rests. */
    tempo?: number;
    /** It has just come down. */
    landed?: boolean;
    /** What the stop has given: once `grown`, the ball carries it. */
    points?: number;
    grown?: boolean;
    /** The word under the points. */
    unit?: string;
    /** Another look than the one that is worn. */
    look?: string | undefined;
  }

  const {
    x,
    y,
    tempo = 0,
    landed = false,
    points = 0,
    grown = false,
    unit = "",
    look = worn.ball,
  }: Props = $props();
  /** As people write it: 1,005 in English. */
  const figures = $derived(points.toLocaleString(getLocale()));
</script>

<!-- You: it climbs the stairs, follows the letters, and gives the five. -->
<span
  class="ball"
  class:landed
  class:waiting={tempo > 0}
  class:grown
  class:plain={look === "plain"}
  class:sun={look === "ball.sun"}
  class:record={look === "ball.record"}
  style:transform="translate({x}px, {y}px)"
  style:--beat="{60 / Math.max(1, tempo)}s"
  style:--bounces={Math.max(1, Math.min(4, Math.floor(tempo / 14)))}
  aria-hidden="true"
  ><i><Disc {look} /></i>{#if points > 0}<b style:--letters={String(points).length + 1}>+{figures}<small>{unit}</small></b>{/if}</span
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
    transform-origin: 50% 100%;
  }

  .grown i {
    transform: scale(1.78);
    transition: transform 320ms cubic-bezier(0.2, 1.5, 0.4, 1);
  }

  /* Across the foot of the ball: the drawing stays in sight, and the points can be read on any. */
  b {
    position: absolute;
    bottom: calc(0.05 * var(--size));
    left: 50%;
    display: flex;
    gap: 0.2em;
    align-items: baseline;
    padding: 0.06em 0.4em 0.1em;
    color: var(--on-you);
    font-size: calc(0.5 * var(--size));
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 0.95;
    white-space: nowrap;
    opacity: 0;
    transform: translateX(-50%);
  }

  b::before {
    position: absolute;
    z-index: -1;
    background: var(--you);
    content: "";
    inset: 0;
    transform: skewX(var(--lean));
  }

  /* Nothing is drawn on this one: the ball itself carries the points, as large as it has grown. */
  .plain b {
    bottom: 0;
    flex-direction: column;
    gap: 0;
    align-items: center;
    justify-content: center;
    width: calc(1.78 * var(--size));
    height: calc(1.78 * var(--size));
    padding: 0;
    /* From 1000 on they would touch the edge. */
    font-size: calc(min(0.6, 2.4 / var(--letters)) * var(--size));
  }

  .plain b::before {
    content: none;
  }

  small {
    font-size: 0.45em;
    letter-spacing: 0;
  }

  .grown b {
    opacity: 1;
    transition: opacity 120ms 120ms;
  }

  .landed i {
    animation: land 200ms;
  }

  /* It begins with the blow of the landing. */
  .waiting i {
    animation: bounce var(--beat) var(--bounces);
  }

  @keyframes land {
    40% {
      transform: scale(1.12, 0.86);
    }
  }

  /* In the air for half of the beat, and as quick as what falls: then it has a weight. */
  @keyframes bounce {
    8% {
      transform: scale(1.12, 0.86);
      animation-timing-function: cubic-bezier(0.2, 0.7, 0.5, 1);
    }

    34% {
      transform: translateY(-36%);
      animation-timing-function: cubic-bezier(0.5, 0, 0.8, 0.3);
    }

    60% {
      transform: none;
    }

    67% {
      transform: scale(1.07, 0.92);
    }

    80% {
      transform: none;
    }
  }

  /* It turns when it lands. */
  .sun:is(.waiting, .grown) i > :global(svg) {
    --turn: -90deg;

    animation: turn 620ms cubic-bezier(0.2, 0.6, 0.4, 1);
  }

  /* It spins while it waits, and slows down until it rests. */
  .record.waiting i > :global(svg) {
    --turn: -720deg;

    animation: turn calc(var(--bounces) * var(--beat)) 500ms ease-out;
  }

  @keyframes turn {
    from {
      rotate: var(--turn);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .landed i,
    .waiting i,
    .ball i > :global(svg) {
      animation: none;
    }

    .grown :is(i, b) {
      transition: none;
    }
  }
</style>
