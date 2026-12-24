<script lang="ts">
  import { findKey, fingerOf, type Key, KEYS, REST_KEY } from "../data/keyboard";
  import { draw } from "./letters";

  interface Props {
    /** Characters to press: they stand on a block of ink. */
    marked: readonly string[];
    /** Letters to print. The other keys are dots. */
    printed: ReadonlySet<string>;
    /** Letters to print in a softer tone. */
    faint?: ReadonlySet<string>;
    /** A map of where the letters are: too small for the names of the fingers. */
    small?: boolean;
    /** The marked keys have to be typed again. */
    again?: boolean;
  }

  const { marked, printed, faint, small = false, again = false }: Props = $props();

  /** Size of the letters, in key widths, and how wide each of them is, in thousandths. */
  const SIZE = 0.9;
  const WIDTH = 500;
  /** A block of ink. */
  const [WIDE, HIGH] = [0.8, 0.92];
  /** The space bar of a European keyboard. */
  const SPACE = { from: 3.79, to: 9.96, top: 3.62, height: 0.36 };

  const found = $derived(marked.flatMap((character) => findKey(character) ?? []));
  /** What to print on the marked keys: `:` is on the key of the full stop. */
  const asked = $derived(
    new Map(marked.flatMap((character) => {
      const key = findKey(character)?.key;
      return key ? [[key, character] as const] : [];
    })),
  );
  /** With many keys to press at once, the ways would cross. */
  const only = $derived(asked.size === 1 ? [...asked.keys()][0] : undefined);
  /** Where the finger rests, when the key to press is another one. */
  const resting = $derived.by(() => {
    const rest = only && REST_KEY[only.finger];
    return rest === only?.character ? undefined : rest;
  });
  /** Shift goes to the hand that is free. */
  const shifts = $derived([
    ...new Set(found.filter(({ shift }) => shift).map(({ key }) => (key.finger < 4 ? 13.4 : 0.62))),
  ]);

  /** The name of a finger, below the key where it rests: that is where it starts from. */
  const names = $derived.by(() => {
    if (small) return [];
    const list = shifts.map((x) => ({ x, y: 3.68, name: "mignolo" }));
    if (only) {
      // In the lowest row the block takes that place, and the name goes below it.
      const below = only.row === 3 ? only : findKey(REST_KEY[only.finger] ?? "")?.key;
      if (below) list.push({ x: below.x, y: below.row + 0.69, name: fingerOf(only.character) });
    }
    return list;
  });

  const top = $derived([...asked.keys()].some((key) => key.row === 0) ? -0.5 : 0.5);
  /** The letters stand in the middle, and there is room for both Shift keys. */
  const view = $derived(small ? `1.45 ${top} 12.1 ${3.55 - top}` : `0.2 ${top} 14.6 ${4 - top}`);
  const keys = $derived(KEYS.filter((key) => key.row > 0 || asked.has(key)));

  /** How heavy the letter of a key is, or nothing for a dot. */
  function weightOf(key: Key): number | undefined {
    const { character } = key;
    if (asked.has(key)) return 76;
    if (!printed.has(character) && !faint?.has(character) && character !== resting) return;
    return character === resting ? 76 : small ? 48 : 32;
  }
</script>

{#snippet name(x: number, y: number, text: string)}
  <!-- In hundredths of a key: no browser has to round a type size below one pixel. -->
  <text transform="translate({x} {y}) scale(0.01)" text-anchor="middle">{text}</text>
{/snippet}

<svg viewBox={view} class:again aria-hidden="true">
  {#each keys as key (key.character)}
    {@const weight = weightOf(key)}
    {#if asked.has(key)}
      <rect class="block" x={key.x - WIDE / 2} y={key.row - HIGH / 2} width={WIDE} height={HIGH} />
    {/if}
    {#if weight === undefined}
      <circle cx={key.x} cy={key.row} r={small ? 0.06 : 0.045} />
    {:else}
      <path
        class:marked={asked.has(key)}
        class:faint={faint?.has(key.character) && !printed.has(key.character) && key.character !== resting}
        d={draw(asked.get(key) ?? key.character, WIDTH, weight)}
        transform="translate({key.x - (SIZE * WIDTH) / 2000} {key.row - 0.433}) scale({SIZE / 1000})"
      />
    {/if}
    {#if key.character === resting}
      <!-- The finger starts from here: the same bar that stands below the letter to type. -->
      <rect x={key.x - 0.32} y={key.row + 0.43} width="0.64" height="0.08" />
    {:else if key.character === "f" || key.character === "j"}
      <rect class:marked={asked.has(key)} x={key.x - 0.12} y={key.row + (asked.has(key) ? 0.36 : 0.41)} width="0.24" height="0.035" />
    {/if}
  {/each}
  {#each shifts as x (x)}
    <rect class="block" {x} y={3 - HIGH / 2} width={WIDE} height={HIGH} transform="translate({-WIDE / 2})" />
    <path class="marked" d="M{x} 2.74l.26 .27h-.13v.22h-.26v-.22h-.13z" />
  {/each}
  {#each names as { x, y, name: text } (x)}{@render name(x, y, text)}{/each}
  {#if marked.includes(" ")}
    <rect x={SPACE.from} y={SPACE.top} width={SPACE.to - SPACE.from} height={SPACE.height} />
    <g class="marked">{@render name((SPACE.from + SPACE.to) / 2, 3.875, "pollice")}</g>
  {/if}
</svg>

<style>
  svg {
    display: block;
    fill: var(--ink);
  }

  text {
    font-size: 23.5px;
    font-weight: 600;
  }

  .again .block {
    fill: var(--red);
  }

  .marked {
    fill: var(--paper);
  }

  .faint {
    fill: var(--typed);
  }

  circle {
    fill: var(--line);
  }
</style>
