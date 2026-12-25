<script module lang="ts">
  import type { Game } from "../../learn/free";

  export type Thing = "test" | "text" | Game | "code";

  /** Blocks for words, as on a page: from the left, from above, wide, tall. The step is at 100. */
  const BLOCKS: Readonly<Record<Thing, readonly (readonly [number, number, number, number])[]>> = {
    // The flag at the end of a race.
    test: [
      [0, 0, 7, 100],
      ...[0, 1, 2, 3, 4].flatMap((column) =>
        [0, 1, 2]
          .filter((row) => (row + column) % 2 === 0)
          .map((row) => [7 + 19 * column, 17 * row, 19, 17] as const),
      ),
    ],
    // Books, one on the other.
    text: [
      [0, 77, 12, 19],
      [16, 77, 84, 19],
      [12, 54, 12, 19],
      [28, 54, 62, 19],
      [2, 31, 12, 19],
      [18, 31, 76, 19],
      [22, 8, 12, 19],
      [38, 8, 44, 19],
    ],
    // Words that fall.
    rain: [
      [58, 0, 42, 13],
      [6, 14, 34, 13],
      [46, 36, 30, 13],
      [74, 60, 36, 13],
      [14, 66, 44, 13],
    ],
    // One word, and what is left of it.
    echo: [
      [0, 72, 100, 22],
      [0, 50, 100, 13],
      [0, 34, 100, 8],
      [0, 23, 100, 4],
      [0, 15, 100, 2],
    ],
    beat: [],
    // Lines that go in, and come back.
    code: [
      [0, 6, 52, 13],
      [22, 29, 74, 13],
      [44, 52, 46, 13],
      [0, 75, 34, 13],
    ],
  };
</script>

<script lang="ts">
  const { thing }: { thing: Thing } = $props();
</script>

<!-- What the words do there, as a shape on its step, in the colour of the step. -->
<svg viewBox="0 0 110 100" aria-hidden="true">
  {#each BLOCKS[thing] as [x, y, width, height] (`${x} ${y}`)}<rect {x} {y} {width} {height} />{/each}
  <!-- The way of a ball that jumps in time. -->
  {#if thing === "beat"}<path d="M4 100Q21 -30 38 100Q55 -30 72 100Q89 -30 106 100" />{/if}
</svg>

<style>
  svg {
    display: block;
    overflow: visible;
    fill: currentcolor;
  }

  /* The step leans, and a jump does not. */
  path {
    fill: none;
    stroke: currentcolor;
    stroke-width: 8;
    transform: skewX(calc(-1 * var(--lean)));
    transform-origin: 0 100%;
  }
</style>
