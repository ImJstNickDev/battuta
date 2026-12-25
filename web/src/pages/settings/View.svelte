<script lang="ts">
  import Disc from "../../look/Disc.svelte";
  import Metronome from "../../look/Metronome.svelte";
  import { LEAN } from "../../look/stairs";

  const { road }: { road: boolean } = $props();

  /** A leaning block on its left foot. */
  const block = (x: number, foot: number, width: number, height: number) =>
    `M${x} ${foot}l${-LEAN * height} ${-height}h${width}l${LEAN * height} ${height}z`;

  const STEPS = [34, 46, 60, 80, 96].map((height, index) => ({
    height,
    x: [46, 84, 122, 206, 244][index] ?? 0,
    width: index === 2 ? 80 : 34,
  }));
  const topOf = ({ x, height, width }: (typeof STEPS)[number]) => [
    x + width / 2 - LEAN * height,
    110 - height,
  ];
  const jumps = STEPS.slice(1).map((step, index) => {
    const [x0 = 0, y0 = 0] = topOf(STEPS[index] ?? step);
    const [x1 = 0, y1 = 0] = topOf(step);
    return `M${x0} ${y0}Q${(x0 + x1) / 2} ${Math.min(y0, y1) - 34} ${x1} ${y1}`;
  });
  const KEYS = [
    [40, 98],
    [92, 60],
    [142, 104],
    [226, 60],
    [272, 98],
  ] as const;
</script>

<!-- The path in small, either way. The middle one is today's. -->
<svg class="view" viewBox="0 0 310 112" aria-hidden="true">
  {#if road}
    <path class="way" d="M0 84C30 84 40 84 54 84S90 46 104 46 140 78 170 78" />
    <path class="way later" d="M170 78C210 78 220 46 238 46S270 84 290 84" />
    {#each KEYS as [x, foot], index (x)}
      <path
        class={index < 2 ? "done" : index === 2 ? "today" : "later"}
        d={block(x, foot, index === 2 ? 66 : 36, index === 2 ? 56 : 28)}
      />
    {/each}
    <!-- A metronome walks here, and not a ball. -->
    <svg x="133" y="4" width="38" height="46"><Metronome tempo={60} /></svg>
  {:else}
    {#each jumps as jump, index (jump)}<path class="jump" class:later={index > 1} d={jump} />{/each}
    {#each STEPS as { x, width, height }, index (x)}
      <path
        class={index < 2 ? "done" : index === 2 ? "today" : "later"}
        d={block(x, 112, width, height)}
      />
    {/each}
    <svg x="128" y="32" width="18" height="18"><Disc /></svg>
  {/if}
</svg>

<style>
  svg {
    --tall: 100%;

    display: block;
    overflow: visible;
  }

  .view {
    width: min(100%, 22rem);
  }

  path {
    fill: var(--later);
  }

  .done {
    fill: var(--done);
  }

  .today {
    fill: var(--strike);
  }

  .way,
  .jump {
    fill: none;
    stroke: var(--done);
    stroke-width: 4;
  }

  .way {
    stroke-width: 12;
  }

  :is(.way, .jump).later {
    stroke: var(--later);
  }
</style>
