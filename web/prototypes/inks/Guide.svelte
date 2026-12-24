<script lang="ts">
  import { directions, findKey, type Key, KEYS, REST_LANE } from "../data/keyboard";
  import type { Learner } from "../data/learner";

  interface Props {
    learner: Learner;
    /** The character to look for, or nothing when no help is needed. */
    needed: string | undefined;
    /** First lessons: the guide never leaves and shows the lane of every finger. */
    lesson: boolean;
  }

  const { learner, needed, lesson }: Props = $props();

  /** The three rows of letters. The digits come up only when one of them is needed. */
  const ROWS_OF_LETTERS = KEYS.filter((key) => key.row > 0);
  const SLOPE = 5 / 12;

  /** Where a finger rests, and the key it goes to. */
  interface Reach {
    from: { x: number; row: number };
    to: { x: number; row: number };
  }

  const home = (finger: number) => ({ x: 2.25 + (REST_LANE[finger] ?? 0), row: 2 });

  const reaches = $derived.by((): Reach[] => {
    if (needed === undefined) return [];
    if (needed === " ") return [{ from: { x: 5, row: 4 }, to: { x: 9, row: 4 } }];
    const found = findKey(needed);
    if (!found) return [];
    const { key, shift } = found;
    const reach = { from: home(key.finger), to: key };
    if (!shift) return [reach];
    const other = key.finger < 4 ? 7 : 0;
    return [reach, { from: home(other), to: { x: other === 0 ? 0.62 : 13.5, row: 3 } }];
  });
  /** Where the arrow of the Shift key goes, when that key is needed. */
  const shift = $derived(reaches[1]?.to);

  /** The key asked for, when it is in the row of digits. */
  const upper = $derived(reaches.find(({ to }) => to.row === 0)?.to);
  const visible = $derived([...ROWS_OF_LETTERS, ...KEYS.filter((key) => key === upper)]);

  /** The key to press shows the character asked for, even when it needs Shift. */
  const wanted = $derived(needed === undefined ? undefined : findKey(needed)?.key);
  const met = (key: Key) =>
    key === wanted ||
    learner.letters.has(key.character) ||
    (lesson && learner.today.includes(key.character));
  /** Borders between the fingers, at the slope of the real columns. */
  const BORDERS = [0.5, 1.5, 2.5, 4.5, 6.5, 7.5, 8.5];
  const border = (lane: number, row: number) => 1.5 + lane + SLOPE * row;
</script>

<div class="guide" class:shown={lesson || needed !== undefined}>
  <p aria-live="polite">
    {#if needed !== undefined}
      <strong>{needed === " " ? "spazio" : needed}</strong>
      {directions(needed)}
    {:else if lesson}
      Appoggia gli indici sui due tasti col rilievo: f e j.
    {/if}
  </p>
  <svg viewBox="0.2 {upper ? -0.5 : 0.4} 13.75 {upper ? 5 : 4.1}" aria-hidden="true">
    {#if lesson}
      {#each BORDERS as lane (lane)}
        <line class="border" x1={border(lane, 0.45)} y1="0.45" x2={border(lane, 3.45)} y2="3.45" />
      {/each}
    {/if}
    {#each reaches as { from, to }, index (index)}
      <line class="reach edge" x1={from.x} y1={from.row} x2={to.x} y2={to.row} />
      <line class="reach" x1={from.x} y1={from.row} x2={to.x} y2={to.row} />
    {/each}
    {#if shift}
      <path class="arrow" d="M{shift.x} {shift.row - 0.19}l.2 .2h-.1v.17h-.2v-.17h-.1z" />
    {/if}
    {#each visible as key (key.character)}
      {#if met(key)}
        <text x={key.x} y={key.row + 0.15}>{key === wanted ? needed : key.character}</text>
      {:else}
        <circle cx={key.x} cy={key.row} r="0.045" />
      {/if}
      {#if key.character === "f" || key.character === "j"}
        <line class="ridge" x1={key.x - 0.14} y1={key.row + 0.33} x2={key.x + 0.14} y2={key.row + 0.33} />
      {/if}
    {/each}
  </svg>
</div>

<style>
  .guide {
    display: grid;
    grid-template-columns: minmax(8rem, 1fr) minmax(0, 3.2fr);
    gap: 1.5rem;
    align-items: center;
    min-height: 0;
    padding: 0.75rem 0 1rem;
    visibility: hidden;
  }

  .shown {
    visibility: visible;
  }

  strong {
    display: block;
    font-size: 1.75rem;
    font-weight: 600;
    line-height: 1.2;
  }

  svg {
    justify-self: end;
    width: 100%;
    height: 100%;
    max-height: 21rem;
    min-height: 0;
  }

  text {
    fill: var(--ink);
    font-size: 0.42px;
    text-anchor: middle;
  }

  circle {
    fill: var(--line);
  }

  .ridge {
    stroke: var(--ink);
    stroke-width: 0.045;
  }

  .arrow {
    fill: none;
    stroke: var(--ink);
    stroke-linejoin: round;
    stroke-width: 0.035;
  }

  .border {
    stroke: var(--line);
    stroke-width: 0.025;
  }

  .reach {
    stroke: var(--wash);
    stroke-linecap: round;
    stroke-width: 0.7;
  }

  .reach.edge {
    stroke: var(--ink);
    stroke-width: 0.78;
  }
</style>
