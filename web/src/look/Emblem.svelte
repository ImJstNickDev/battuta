<script lang="ts">
  import type { Standing } from "../game/types";
  import { drawingOf, TONES } from "./emblems";

  interface Props {
    standing: Standing;
    /** In design pixels. */
    size: number;
    /** Where somebody was until a moment ago, below `standing`: what is new is built before the
        eyes, in 900 ms at most. Rank -1 is before the first. */
    from?: Standing | undefined;
    /** For who listens, where the name of the rank is not written next to it. */
    label?: string | undefined;
  }

  const { standing, size, from, label }: Props = $props();

  /** The blocks that were there, when others land on them. A new rank is built from nothing. */
  const old = $derived(
    from?.rank === standing.rank && from.division < standing.division ? from.division + 1 : 0,
  );
</script>

<svg
  viewBox="0 0 96 96"
  class:built={from && from.rank < standing.rank}
  class:grown={old > 0}
  style:--size={size}
  style:--old={old}
  style:--top={standing.division}
  role="img"
  aria-label={label}
  aria-hidden={!label}
>
  {#each drawingOf(standing) as { kind, d, tone, nth }, index (index)}
    <path class={kind} {d} style:--tone={TONES[tone]} style:--nth={nth} />
  {/each}
</svg>

<style>
  svg {
    --begin: 0ms;
    --beat: 200ms;

    display: block;
    flex: none;
    overflow: visible;
    width: calc(var(--size) * var(--d));
    transform-origin: 50% 98%;
  }

  path {
    fill: var(--tone);
    transform-origin: 48px 86px;
  }

  /* Last: it has the outline of what is finished. */
  .ground {
    --late: 700ms;
    --way: 0;

    stroke: var(--tone);
    stroke-width: 5;
  }

  .blades {
    --late: calc(320ms + 60ms * var(--nth));
    --way: 0;
    --small: 0.45;
    --pace: cubic-bezier(0.2, 1.4, 0.4, 1);
  }

  /* Down along the arm. The beat is as long as a fall: the blocks that were there have landed
     before the first moment. */
  .block {
    --late: calc(var(--begin) + var(--beat) * (var(--nth) - var(--old)));
    --way: -14.2px -34px;
  }

  .built {
    --begin: 460ms;
    --beat: 60ms;
  }

  @media (prefers-reduced-motion: no-preference) {
    .built path,
    .grown .block {
      animation: arrive 200ms var(--late, 100ms) var(--pace, ease-in) backwards;
    }

    /* The blow of the body sets it in motion. */
    .built .arm {
      transform-origin: 70px 81px;
      animation:
        arrive 200ms 100ms ease-in backwards,
        swing 500ms 300ms backwards;
    }

    /* Everything gives way to the last block. */
    .built,
    .grown {
      animation: give 120ms calc(var(--begin) + 200ms + var(--beat) * (var(--top) - var(--old)));
    }

    /* And the base to the body. */
    .built .base {
      animation:
        arrive 200ms ease-in backwards,
        give 120ms 300ms;
    }
  }

  @keyframes arrive {
    from {
      opacity: 0;
      translate: var(--way, 0 -34px);
      scale: var(--small, 1);
    }

    40% {
      opacity: 1;
    }
  }

  @keyframes give {
    40% {
      scale: 1.05 0.93;
    }
  }

  @keyframes swing {
    from {
      rotate: 26deg;
    }

    55% {
      rotate: -9deg;
    }
  }

  @media (forced-colors: active) {
    path {
      fill: CanvasText;
    }

    .ground,
    .block,
    .white {
      fill: Canvas;
    }

    .white {
      stroke: CanvasText;
      stroke-width: 3;
    }
  }
</style>
