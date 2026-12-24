<script lang="ts">
  import { directions, findKey, type Key, KEYS, REST_LANE } from "../data/keyboard";
  import type { Learner } from "../data/learner";
  import type { Slip } from "../data/session";

  interface Props {
    learner: Learner;
    /** The character to look for, or nothing when no help is needed. */
    needed: string | undefined;
    /** First lessons: the guide never leaves and shows the keys of each finger. */
    lesson: boolean;
    slip: Slip | undefined;
  }

  const { learner, needed, lesson, slip }: Props = $props();

  /** The three rows of letters. The digits come up only when one of them is needed. */
  const ROWS_OF_LETTERS = KEYS.filter((key) => key.row > 0);
  const SLOPE = 5 / 12;
  /** Side of a key that is drawn, in key widths. */
  const SIDE = 0.86;
  /** Edges of the space bar, on a European keyboard. */
  const SPACE = { from: 3.79, to: 9.96 };

  interface Place {
    readonly x: number;
    readonly row: number;
  }
  /** Where a finger rests, and the key it goes to. */
  interface Reach {
    readonly from: Place;
    readonly to: Place;
  }

  const home = (finger: number): Place => ({ x: 2.25 + (REST_LANE[finger] ?? 0), row: 2 });

  const found = $derived(needed === undefined ? undefined : findKey(needed));
  const wanted = $derived(found?.key);
  /** The Shift key of the other hand. */
  const shift = $derived.by((): Reach | undefined => {
    if (!found?.shift) return;
    const finger = found.key.finger < 4 ? 7 : 0;
    return { from: home(finger), to: { x: finger === 0 ? 0.62 : 13.4, row: 3 } };
  });
  const reaches = $derived<Reach[]>([
    ...(wanted ? [{ from: home(wanted.finger), to: wanted }] : []),
    ...(shift ? [shift] : []),
  ]);

  const upper = $derived(wanted?.row === 0);
  const visible = $derived(wanted && upper ? [...ROWS_OF_LETTERS, wanted] : ROWS_OF_LETTERS);
  const met = (key: Key) =>
    learner.letters.has(key.character) || (lesson && learner.today.includes(key.character));

  const moves = ({ from, to }: Reach) => from.x !== to.x || from.row !== to.row;
  /** From the edge of the key where the finger rests to the middle of the other one. */
  function way({ from, to }: Reach): string {
    const [dx, dy] = [to.x - from.x, to.row - from.row];
    const skip = SIDE / 2 / Math.max(Math.abs(dx), Math.abs(dy));
    return `M${from.x + dx * skip} ${from.row + dy * skip}L${to.x} ${to.row}`;
  }

  /** A point of the slanted border between two lanes. */
  const border = (lane: number, row: number) => `${1.5 + lane + SLOPE * row} ${row}`;
  /** The keys of the finger to use, at the slope of the real columns. */
  const lanes = $derived.by(() => {
    if (!lesson || !wanted) return;
    const own = KEYS.filter((key) => key.row > 0 && key.finger === wanted.finger && key.lane >= 0);
    const edges = own.map((key) => key.lane);
    const [first, last] = [Math.min(...edges), Math.max(...edges) + 1];
    const corners = [border(first, 0.5), border(last, 0.5), border(last, 3.5), border(first, 3.5)];
    return `M${corners.join("L")}Z`;
  });

  const name = (character: string | undefined) =>
    character === " " ? "lo spazio" : `la ${character}`;
</script>

<div class="guide" class:shown={lesson || needed !== undefined}>
  <div aria-live="polite">
    {#if needed !== undefined}
      <p><strong>{needed === " " ? "spazio" : needed}</strong> {directions(needed)}</p>
    {:else if lesson}
      <p>Appoggia gli indici sui due tasti col rilievo: f e j.</p>
    {/if}
    {#if slip}
      <p class="slip">
        Hai scritto {name(slip.typed)} al posto {slip.wanted === " " ? "dello spazio" : `della ${slip.wanted}`}.
        {#if slip.next}Vai avanti con {name(slip.next)}, oppure torna{:else}Torna{/if} indietro con il
        tasto sopra Invio.
      </p>
    {/if}
  </div>
  <svg viewBox="0.1 {upper ? -0.5 : 0.5} 13.8 {upper ? 5 : 4}" aria-hidden="true">
    {#if lanes}<path class="lane" d={lanes} />{/if}
    {#each reaches as reach, index (index)}
      {#if moves(reach)}
        <rect class="rest" x={reach.from.x - SIDE / 2} y={reach.from.row - SIDE / 2} width={SIDE} height={SIDE} />
        <path class="way" d={way(reach)} />
      {/if}
      <rect x={reach.to.x - SIDE / 2} y={reach.to.row - SIDE / 2} width={SIDE} height={SIDE} />
    {/each}
    {#if shift}
      <path class="arrow" d="M{shift.to.x} {shift.to.row - 0.22}l.24 .24h-.12v.2h-.24v-.2h-.12z" />
    {/if}
    {#if needed === " "}
      <rect x={SPACE.from} y={4 - SIDE / 2} width={SPACE.to - SPACE.from} height={SIDE} />
      <text class="pressed" x={(SPACE.from + SPACE.to) / 2} y="4.13">spazio</text>
    {/if}
    {#each visible as key (key.character)}
      {#if key === wanted}
        <text class="pressed" x={key.x} y={key.row + 0.15}>{needed}</text>
      {:else if met(key)}
        <text x={key.x} y={key.row + 0.15}>{key.character}</text>
      {:else}
        <circle cx={key.x} cy={key.row} r="0.045" />
      {/if}
      {#if key.character === "f" || key.character === "j"}
        <path class="ridge" class:pressed={key === wanted} d="M{key.x - 0.14} {key.row + 0.3}h.28" />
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

  .slip {
    margin-top: 0.75rem;
    color: var(--red);
  }

  svg {
    justify-self: end;
    width: 100%;
    height: 100%;
    max-height: 21rem;
    min-height: 0;
  }

  text,
  rect {
    fill: var(--ink);
  }

  text {
    font-size: 0.42px;
    text-anchor: middle;
  }

  text.pressed {
    fill: var(--paper);
    font-weight: 600;
  }

  circle {
    fill: var(--line);
  }

  .ridge,
  .way {
    stroke: var(--ink);
    stroke-width: 0.045;
  }

  .ridge.pressed {
    stroke: var(--paper);
  }

  .way {
    stroke-width: 0.16;
  }

  .rest {
    fill: none;
    stroke: var(--ink);
    stroke-width: 0.045;
  }

  .lane {
    fill: var(--wash);
  }

  .arrow {
    fill: var(--paper);
  }
</style>
