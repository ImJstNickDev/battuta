<script lang="ts">
  import HighFive from "./HighFive.svelte";

  interface Props {
    /** How much is behind, from 0 to 1. */
    share?: number;
    /** With a time instead, the ball goes by the clock once it has `begun`. */
    seconds?: number;
    begun?: boolean;
  }

  const { share = 0, seconds = 0, begun = false }: Props = $props();
</script>

<!-- How far you are: when the ball reaches the hand, the stop is done. -->
<div class="way" aria-hidden="true">
  <span class="hand"><HighFive /></span>
  <div class="done">
    <i class:clock={seconds > 0 && begun} style:--share={share} style:--time="{seconds}s"></i>
  </div>
</div>

<style>
  .way {
    --ball: 1.5rem;
    --tall: 3.375rem;

    position: relative;
    height: 0.5rem;
    margin-right: calc(0.375 * var(--tall));
    background: var(--later);
  }

  /* Its palm is where the line ends. */
  .hand {
    position: absolute;
    top: calc(50% - 0.68 * var(--tall));
    right: calc(-0.375 * var(--tall));
  }

  .done {
    position: relative;
    height: 100%;
    clip-path: inset(-1rem calc(var(--ball) / -2) -1rem 0);
  }

  /* As long as the way, with the ball at its end: what moves is a transform. */
  i {
    position: relative;
    display: block;
    height: 100%;
    background: var(--done);
    transform: translateX(calc((var(--share) - 1) * (100% - var(--ball) / 2)));
    transition: transform 240ms ease-out;
  }

  i::after {
    position: absolute;
    top: calc(50% - var(--ball) / 2);
    right: calc(var(--ball) / -2);
    width: var(--ball);
    height: var(--ball);
    border-radius: 50%;
    background: var(--you);
    content: "";
  }

  .clock {
    animation: pass var(--time) linear forwards;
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
