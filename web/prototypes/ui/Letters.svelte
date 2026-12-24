<script lang="ts">
  import { KEYS } from "../data/keyboard";
  import { LEAN } from "./stairs";

  interface Props {
    /** Every letter to learn, and the ones that are yours. */
    all: ReadonlySet<string>;
    known: ReadonlySet<string>;
    /** The ones of the unit of today. */
    now: ReadonlySet<string>;
  }

  const { all, known, now }: Props = $props();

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
<svg viewBox="{-side / 2 - lean} {-side / 2} {(11 + LEAN) * U + side + 2 * lean} {2 * U + side}" aria-hidden="true">
  {#each keys as { character, x, y } (character)}
    <g class:now={now.has(character)} class:known={known.has(character)} transform="translate({x} {y})">
      <path d={shape} />
      <text y="4.5">{character}</text>
    </g>
  {/each}
</svg>

<style>
  svg {
    display: block;
    width: calc(330 * var(--d));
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

  .now path {
    fill: var(--strike);
  }

  .now text {
    fill: var(--on-strike);
  }

  .known path {
    fill: var(--done);
  }

  .known text {
    fill: var(--on-done);
  }

</style>
