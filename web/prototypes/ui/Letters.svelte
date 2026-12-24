<script lang="ts">
  import { KEYS } from "../data/keyboard";
  import { LEAN } from "./stairs";

  interface Props {
    /** Every letter to learn, and the ones already met. */
    all: ReadonlySet<string>;
    known: ReadonlySet<string>;
    /** The ones of the unit of today. */
    fresh: ReadonlySet<string>;
  }

  const { all, known, fresh }: Props = $props();

  const U = 26;
  const keys = $derived(
    KEYS.filter(({ character, row }) => row > 0 && all.has(character)).map(({ character, lane, row }) => ({
      character,
      x: (lane + LEAN * (row - 1)) * U,
      y: (row - 1) * U,
    })),
  );
  const side = U - 2.5;
  const lean = (LEAN * side) / 2;
  const shape = `M${-side / 2 - lean} ${-side / 2}h${side}l${2 * lean} ${side}h${-side}z`;
</script>

<!-- The letters you have, where they are on the keyboard. -->
<svg viewBox="{-side / 2 - lean} {-side / 2} {11.9 * U} {2 * U + side}" aria-hidden="true">
  {#each keys as { character, x, y } (character)}
    <g class:known={known.has(character)} class:fresh={fresh.has(character)} transform="translate({x} {y})">
      <path d={shape} />
      <text y="4.5">{character}</text>
    </g>
  {/each}
</svg>

<style>
  svg {
    display: block;
    width: calc(310 * var(--d));
    overflow: visible;
  }

  path {
    fill: var(--later);
  }

  text {
    fill: color-mix(in oklab, var(--later), var(--ink) 55%);
    font-size: 15px;
    font-weight: 600;
    text-anchor: middle;
  }

  .known path {
    fill: var(--done);
  }

  .known text {
    fill: var(--on-done);
  }

  .fresh path {
    fill: var(--you);
  }

  .fresh text {
    fill: var(--on-you);
  }
</style>
