<script lang="ts">
  import { findKey, type Key, KEYS, REST_KEY } from "../data/keyboard";
  import { draw } from "./letters";

  interface Props {
    /** Characters to press: they stand on a block of ink. */
    marked: readonly string[];
    /** Letters to print. The other keys are dots. */
    printed?: ReadonlySet<string>;
    /** Letters to print in a softer tone. */
    faint?: ReadonlySet<string>;
    /** Every key of the finger to use stands out. */
    fingers?: boolean;
    /** A map of where a key is, too small to read the others. */
    small?: boolean;
    /** The marked keys have to be typed again. */
    again?: boolean;
  }

  const {
    marked,
    printed,
    faint,
    fingers = false,
    small = false,
    again = false,
  }: Props = $props();

  /** Size of the letters, in key widths, and how wide each of them is, in thousandths. */
  const SIZE = 0.9;
  const WIDTH = 500;
  /** A block of ink. */
  const [WIDE, HIGH] = [0.8, 0.92];
  /** The space bar of a European keyboard. */
  const SPACE = { from: 3.79, to: 9.96, top: 3.62, height: 0.36 };
  const HEAVY = 100;

  const found = $derived(marked.flatMap((character) => findKey(character) ?? []));
  /** What to print on the marked keys: `:` is on the key of the full stop. */
  const asked = $derived(
    new Map(marked.flatMap((character) => {
      const key = findKey(character)?.key;
      return key ? [[key, character] as const] : [];
    })),
  );
  /** Where the finger rests, when the key to press is another one. */
  const resting = $derived.by(() => {
    const [key, ...others] = asked.keys();
    // With many keys to press at once, the ways would cross.
    const rest = key && others.length === 0 ? REST_KEY[key.finger] : undefined;
    return new Set(rest !== undefined && rest !== key?.character ? [rest] : []);
  });
  /** Shift goes to the hand that is free. */
  const shifts = $derived(found.filter(({ shift }) => shift).map(({ key }) => (key.finger < 4 ? 13.4 : 0.62)));

  const top = $derived([...asked.keys()].some((key) => key.row === 0) ? -0.5 : 0.5);
  /** The letters stand in the middle, and there is room for both Shift keys. */
  const view = $derived(small ? `1.45 ${top} 12.1 ${3.55 - top}` : `0.2 ${top} 14.6 ${4 - top}`);
  const keys = $derived(KEYS.filter((key) => key.row > 0 || asked.has(key)));

  const sameFinger = (key: Key) =>
    fingers && [...asked.keys()].some((other) => other.finger === key.finger);

  /** How heavy the letter of a key is, or nothing for a dot. */
  function weightOf(key: Key): number | undefined {
    const { character } = key;
    if (asked.has(key)) return 76;
    if (small) return resting.has(character) ? 70 : undefined;
    if (!printed?.has(character) && !faint?.has(character) && !resting.has(character)) return;
    return sameFinger(key) ? HEAVY : 32;
  }
</script>

<svg viewBox={view} class:again aria-hidden="true">
  {#each keys as key (key.character)}
    {@const weight = weightOf(key)}
    {#if asked.has(key)}
      <rect class="block" x={key.x - WIDE / 2} y={key.row - HIGH / 2} width={WIDE} height={HIGH} />
    {/if}
    {#if weight === undefined}
      <circle class:finger={sameFinger(key)} cx={key.x} cy={key.row} r={small ? 0.06 : sameFinger(key) ? 0.09 : 0.045} />
    {:else}
      <path
        class:marked={asked.has(key)}
        class:faint={faint?.has(key.character) && !printed?.has(key.character) && !resting.has(key.character)}
        d={draw(asked.get(key) ?? key.character, WIDTH, weight)}
        transform="translate({key.x - (SIZE * WIDTH) / 2000} {key.row - 0.433}) scale({SIZE / 1000})"
      />
    {/if}
    {#if resting.has(key.character)}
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
  {#if marked.includes(" ")}
    <rect x={SPACE.from} y={SPACE.top} width={SPACE.to - SPACE.from} height={SPACE.height} />
  {/if}
</svg>

<style>
  svg {
    display: block;
    fill: var(--ink);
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

  .finger {
    fill: var(--ink);
  }
</style>
