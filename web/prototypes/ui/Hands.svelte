<script lang="ts">
  import { findKey, type Finger, KEYS, type Key as KeyPlace } from "../data/keyboard";
  import { LEAN, leaning, type Point } from "./shapes";

  interface Props {
    /** Letters printed on the keys: the ones already met. */
    known: ReadonlySet<string>;
    /** The character to press, if it has to be shown. */
    wanted?: string | undefined;
    /** The key just pressed by mistake. */
    slipped?: string | undefined;
  }

  const { known, wanted, slipped }: Props = $props();

  /** Size of a key, and the row where the hands rest. */
  const U = 68;
  const REST = 2;
  const at = (lane: number, row: number): Point => [
    (lane - 5.5 + (row - REST) * LEAN) * U,
    (row - REST) * U,
  ];

  const SMALL = leaning(U - 7, U - 13, 7, 8);
  const BAR = leaning(6.2 * U, U - 13, 7, 8);
  const SHIFT = leaning(1.7 * U, U - 13, 7, 8);
  const [spaceX, spaceY] = at(4.9, 4);

  /** The rows that the letters met so far need. */
  const top = $derived(KEYS.some(({ character, row }) => row === 0 && known.has(character)) ? 0 : 1);
  const keys = $derived(KEYS.filter(({ row }) => row >= top));
  const capitals = $derived(wanted !== undefined && findKey(wanted)?.shift === true);

  const target = $derived(wanted === undefined || wanted === " " ? undefined : findKey(wanted)?.key);
  const mistaken = $derived(slipped === undefined ? undefined : findKey(slipped)?.key);
  const bar = $derived(wanted === " ");

  /** Middle of the little finger's key: Shift is pressed by the hand that does not type. */
  const SHIFTS: readonly [Point, Point] = [at(-2.4, 3), at(11.1, 3)];

  /** Where each finger rests, and where its line leaves the window. */
  const HOMES: readonly { lane: number; foot: number }[] = [
    { lane: 0, foot: -305 },
    { lane: 1, foot: -263 },
    { lane: 2, foot: -221 },
    { lane: 3, foot: -179 },
    { lane: 6, foot: 63 },
    { lane: 7, foot: 105 },
    { lane: 8, foot: 147 },
    { lane: 9, foot: 189 },
  ];
  const THUMBS: readonly { from: number; to: number }[] = [
    { from: -180, to: -84 },
    { from: 64, to: -4 },
  ];

  /** A finger is a line with a round end: it stops at the lower half of its key. */
  const reach = (foot: number, [x, y]: Point) =>
    `M${foot} 300C${foot} 204 ${x + (foot - x) * 0.18} ${y + 120} ${x} ${y + 24}`;

  const moving = $derived.by(() => {
    const fingers = new Map<number, Point>();
    if (!target) return fingers;
    fingers.set(target.finger, at(target.lane, target.row));
    if (capitals) fingers.set(target.finger < 4 ? 7 : 0, SHIFTS[target.finger < 4 ? 1 : 0]);
    return fingers;
  });

  /** A letter under the moving finger takes the colour of the paper. */
  function covered({ lane, row }: KeyPlace): boolean {
    if (!target || (lane === target.lane && row === target.row)) return false;
    const [x, y] = at(lane, row);
    const home = HOMES[target.finger];
    const [tipX, tipY] = at(target.lane, target.row);
    if (!home || y < tipY) return false;
    // Close enough to the curve: the line from the tip to the foot.
    const share = Math.min(1, Math.max(0, (y - tipY - 24) / (300 - tipY - 24)));
    return Math.abs(tipX + (home.foot - tipX) * share ** 1.6 - x) < 30;
  }

  const placeOf = ({ lane, row }: KeyPlace) => at(lane, row);
  const resting = (finger: number) => !moving.has(finger as Finger);
</script>

{#snippet cap(shape: typeof SMALL, [x, y]: Point, state: string)}
  <g class="cap {state}" transform="translate({x} {y - 6})">
    <path class="side" d={shape.body} />
    <path class="face" d={shape.face} />
  </g>
{/snippet}

<svg
  class="hands"
  viewBox="-490 {(top - REST) * U - 46} 980 {244 + 46 - (top - REST) * U}"
  preserveAspectRatio="xMidYMax meet"
  aria-hidden="true"
>
  {#each keys as key (key.character)}
    {@render cap(SMALL, placeOf(key), key === target ? "wanted" : "")}
  {/each}
  {#if capitals}
    {#each SHIFTS as place, side (side)}
      {@render cap(SHIFT, place, target && target.finger < 4 === (side === 1) ? "wanted" : "")}
    {/each}
  {/if}
  {@render cap(BAR, [spaceX, spaceY], bar ? "wanted" : slipped === " " ? "slipped" : "")}

  <g class="resting">
    {#each THUMBS as { from, to }, thumb (thumb)}
      {#if !(bar && thumb === 1)}<path d="M{from} 300L{to} 150" />{/if}
    {/each}
    {#each HOMES as { lane, foot }, finger (finger)}
      {#if resting(finger)}<path d={reach(foot, at(lane, REST))} />{/if}
    {/each}
  </g>
  {#if mistaken}{@render cap(SMALL, placeOf(mistaken), "slipped")}{/if}
  {#each moving as [finger, place] (finger)}
    <path class="moving" d={reach(HOMES[finger]?.foot ?? 0, place)} />
  {/each}
  {#if bar}<path class="moving" d="M{THUMBS[1]?.from} 300L{THUMBS[1]?.to} 150" />{/if}

  {#each keys as key (key.character)}
    {@const [x, y] = placeOf(key)}
    {#if "fj".includes(key.character)}<path class="bump" d="M{x - 11} {y + 8}h16" />{/if}
    {#if known.has(key.character) || "fj".includes(key.character) || key === mistaken}
      <text
        x={x - 3}
        y={y - 1}
        class:wanted={key === target}
        class:slipped={key === mistaken}
        class:unknown={!known.has(key.character)}
        class:covered={covered(key)}>{key.character}</text
      >
    {/if}
  {/each}
</svg>

<style>
  .hands {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .side {
    fill: var(--key-side);
  }

  .face {
    fill: var(--key);
  }

  .cap.wanted {
    --key: var(--go);
    --key-side: var(--go-side);
  }

  .cap.slipped {
    --key: var(--wrong);
    --key-side: var(--wrong);
  }

  .resting,
  .moving {
    fill: none;
    stroke-width: 48;
    stroke-linecap: round;
  }

  /* One hand, not five lines: where they cross it is not darker. */
  .resting {
    stroke: var(--hand);
    opacity: 0.86;
  }

  .moving {
    stroke: var(--mine);
  }

  text {
    fill: var(--ink);
    font-size: 30px;
    font-weight: 500;
    text-anchor: middle;
  }

  .unknown,
  .bump {
    fill: var(--typed);
  }

  .bump {
    fill: none;
    stroke: var(--typed);
    stroke-width: 3;
    stroke-linecap: round;
  }

  text.wanted {
    fill: var(--on-go);
    font-weight: 800;
  }

  text.slipped,
  text.covered {
    fill: var(--ground);
  }
</style>
