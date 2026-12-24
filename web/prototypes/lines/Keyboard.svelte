<script lang="ts">
  import { type Finger, findKey, FINGER_NAMES, type Key, KEYS, REST_LANE } from "../data/keyboard";
  import type { Learner } from "../data/learner";
  import { laneAt, lanesOf, lineOf, turnOf } from "./geometry";

  interface Props {
    learner: Learner;
    /** Characters to point out, with the finger that types them. */
    marked: readonly string[];
    /** On the typing page only the line that helps is drawn. */
    guide?: boolean;
    /** Letters to print even if the learner has not met them yet. */
    printed?: readonly string[];
    /** Letters that can be opened. Without it, they are only drawn. */
    onchoose?: (character: string | undefined) => void;
    describe?: (character: string) => string;
  }

  const { learner, marked, guide = false, printed = [], onchoose, describe }: Props = $props();

  let width = $state(0);
  let height = $state(0);

  interface Way extends Pick<Key, "finger" | "lane" | "row"> {
    /** Centre of the Shift key, when this finger holds it. */
    shift?: number;
  }
  const LEFT_SHIFT: Way = { finger: 0, lane: -1, row: 3, shift: 0.85 };
  const RIGHT_SHIFT: Way = { finger: 7, lane: 11, row: 3, shift: 13.8 };
  const FINGERS: Finger[] = [0, 1, 2, 3, 4, 5, 6, 7];
  /** Where the guide turns: one line at a time, so there is room for one only. */
  const TURN = 3.85;
  /** From the top of the first row to the lowest line. */
  const BOTTOM = $derived(guide ? 4.45 : 5.45);

  /** The keys to mark, with the character asked for: `:` is on the key of the full stop. */
  const asked = $derived(
    new Map(
      marked.flatMap((character) => {
        const key = findKey(character)?.key;
        return key ? [[key, character]] : [];
      }),
    ),
  );
  /** What the fingers do for the marked keys: Shift goes to the hand that is free. */
  const ways = $derived(
    marked.flatMap((character): Way[] => {
      const found = findKey(character);
      if (!found) return [];
      if (!found.shift) return [found.key];
      return [found.key, found.key.finger < 4 ? RIGHT_SHIFT : LEFT_SHIFT];
    }),
  );

  const met = (key: Key) =>
    learner.letters.has(key.character) || asked.has(key) || printed.includes(key.character);
  const keys = $derived(
    KEYS.filter(
      (key) => key.row > 0 || (!guide && key.character === "ì" && met(key)) || asked.has(key),
    ),
  );

  /** The row of digits takes room only when one of its keys is there. */
  const top = $derived(keys.some((key) => key.row === 0) ? -0.5 : 0.45);
  /** On a phone the drawing is as wide as the window, and finger names are left out. */
  const narrow = $derived(width < 700);
  // Never more than a quarter of the window under the slanted stripes.
  const unit = $derived(narrow ? width / 14.2 : Math.min(width / 18, height / (BOTTOM - top)));
  /** Distance of the keyboard from the left edge of the window, in key widths. */
  const offset = $derived(narrow || unit === 0 ? 0 : (width / unit - 15) / 2);
  /** Free room is shared above and below the drawing. */
  const start = $derived(unit > 0 ? top - 0.5 * (height / unit - BOTTOM + top) : top);

  /** Row of the highest key met on a lane. */
  const topOf = (lane: number) => KEYS.find((key) => key.lane === lane && met(key))?.row;

  /** Thickness: speed of the finger, on one scale for a whole life. */
  function thickness(finger: Finger): number {
    const times = KEYS.filter((key) => key.finger === finger).flatMap((key) => {
      const letter = learner.letters.get(key.character);
      return letter ? [letter.time] : [];
    });
    if (times.length === 0) return 0.08;
    const time = times.reduce((sum, each) => sum + each, 0) / times.length;
    const speed = Math.min(400, Math.max(40, learner.speed));
    const general = 0.1 + 0.18 * Math.log10(speed / 40);
    return Math.min(0.27, Math.max(0.08, general * (learner.pace / time) ** 1.6));
  }

  const weightOf = (key: Key) => {
    const letter = learner.letters.get(key.character);
    if (!letter) return 400;
    return Math.round(400 + 400 * Math.min(1, Math.max(0, (letter.sure - 0.8) / 0.17)));
  };

  const edgeOf = (finger: Finger) => (finger < 4 ? -offset - 0.1 : 15 + offset + 0.1);
  const isMarked = (finger: Finger) => ways.some((way) => way.finger === finger);
  /** Where the finger rests, when the key to type is another one. */
  const rests = $derived(
    guide
      ? ways.flatMap(({ finger, lane, row }) =>
          KEYS.filter(
            (key) => key.finger === finger && key.row === 2 && key.lane === REST_LANE[finger],
          ).filter((key) => key.lane !== lane || row !== 2),
        )
      : [],
  );
</script>

<div
  class="drawing"
  class:narrow
  style:height={narrow && unit > 0 ? `${unit * (BOTTOM - top)}px` : undefined}
  bind:clientWidth={width}
  bind:clientHeight={height}
>
  {#if unit > 0}
    <svg
      aria-hidden="true"
      viewBox="{-offset} {start} {width / unit} {height / unit}"
      style:height="{height}px"
    >
      {#if guide}
        {#each ways as { finger, lane, row, shift } (lane)}
          <path class="way" d={lineOf(finger, lane, row, edgeOf(finger), TURN)} />
          {#if shift}
            <rect class="tile" x={shift - 0.38} y="2.62" width="0.76" height="0.76" />
            <path class="arrow" d="M{shift} 2.78l.24 .24h-.12v.2h-.24v-.2h-.12z" />
          {/if}
        {/each}
        {#if marked.includes(" ")}<path class="way" d="M{laneAt(2.6, 4)} 4H{laneAt(7.4, 4)}" />{/if}
      {:else}
        {#each FINGERS as finger (finger)}
          <g class="line" class:marked={isMarked(finger)} stroke-width={thickness(finger)}>
            {#each lanesOf(finger) as lane (lane)}
              {@const row = topOf(lane)}
              {#if row !== undefined}<path d={lineOf(finger, lane, row, edgeOf(finger))} />{/if}
            {/each}
          </g>
        {/each}
      {/if}
    </svg>

    {#each FINGERS as finger (finger)}
      {#if guide ? isMarked(finger) : lanesOf(finger).some((lane) => topOf(lane) !== undefined)}
        <p
          class="finger"
          class:right={finger >= 4}
          class:marked={isMarked(finger)}
          style:top="{((guide ? TURN : turnOf(finger)) - start) * unit}px"
          style:min-height="{(guide ? 0.2 : thickness(finger)) * unit + 4}px"
        >
          {FINGER_NAMES[finger].split(" ")[0]}
        </p>
      {/if}
    {/each}

    {#each keys as key (key.character)}
      {@const known = met(key)}
      <svelte:element
        this={onchoose ? "button" : "span"}
        class="key"
        class:known
        class:marked={asked.has(key)}
        class:rest={rests.includes(key)}
        role={onchoose ? "button" : undefined}
        type={onchoose ? "button" : undefined}
        aria-label={describe?.(key.character)}
        aria-hidden={onchoose ? undefined : "true"}
        data-letter={onchoose ? key.character : undefined}
        style:left="{(laneAt(key.lane, key.row) + offset) * unit}px"
        style:top="{(key.row - start) * unit}px"
        style:font-size="{unit * 0.74}px"
        style:font-weight={guide ? undefined : weightOf(key)}
        onpointerenter={() => onchoose?.(key.character)}
        onpointerleave={() => onchoose?.(undefined)}
        onfocus={() => onchoose?.(key.character)}
        onblur={() => onchoose?.(undefined)}
      >
        {#if known}<span>{asked.get(key) ?? key.character}</span>{/if}
        {#if key.character === "f" || key.character === "j"}<i class="ridge"></i>{/if}
      </svelte:element>
    {/each}
  {/if}
</div>

<style>
  .drawing {
    position: relative;
    /* From edge to edge of the window. */
    margin: 0 calc(-1 * var(--margin));
    min-height: 0;
  }

  svg {
    position: absolute;
    inset: 0;
    width: 100%;
  }

  path {
    fill: none;
  }

  .line {
    stroke: var(--ink);
    transition: stroke-width 0.7s cubic-bezier(0.2, 0.7, 0.1, 1);
  }

  .line.marked {
    stroke: var(--today);
  }

  .way {
    stroke: var(--today);
    stroke-width: 0.2;
  }

  .tile {
    fill: var(--today);
  }

  .arrow {
    fill: var(--ground);
  }

  .finger {
    display: grid;
    position: absolute;
    align-items: center;
    left: var(--margin);
    padding: 0 0.5rem;
    margin-left: -0.5rem;
    background: var(--ground);
    color: var(--soft);
    font-size: 0.83em;
    line-height: 1.2;
    translate: 0 -50%;
  }

  .narrow .finger {
    display: none;
  }

  .finger.right {
    right: var(--margin);
    left: auto;
    margin: 0 -0.5rem 0 0;
  }

  .finger.marked {
    color: var(--ink);
    font-weight: 600;
  }

  .key {
    display: grid;
    position: absolute;
    place-items: center;
    width: 1em;
    height: 1.12em;
    line-height: 1;
    translate: -50% -50%;
  }

  /* The line stops for its letter, and goes on below it. */
  .known::before {
    position: absolute;
    inset: 0;
    background: var(--ground);
    content: "";
  }

  .key span {
    position: relative;
    margin-top: -0.12em;
  }

  /* Leaning like the lines: it is the only angle in the drawing. */
  .marked::before {
    inset: 0.02em 0;
    background: var(--today);
    transform: skewX(22.62deg);
  }

  .marked {
    color: var(--ground);
  }

  .rest::before {
    inset: 0.04em 0.02em;
    border: max(2px, 0.05em) solid var(--today);
    transform: skewX(22.62deg);
  }

  /* A key not met yet is a dot, and it stops the line in the same way. */
  .key:not(.known)::before {
    width: 0.14em;
    height: 0.14em;
    border-radius: 50%;
    background: var(--rest);
    box-shadow: 0 0 0 0.14em var(--ground);
    content: "";
  }

  .rest:not(.known)::before {
    position: absolute;
    width: auto;
    height: auto;
    border-radius: 0;
    background: var(--ground);
    box-shadow: none;
  }

  /* The bump under the index fingers, as on the real keys. */
  .ridge {
    position: absolute;
    bottom: 0.08em;
    width: 0.32em;
    height: 0.05em;
    background: currentColor;
  }

  button.key:focus-visible {
    outline-offset: -2px;
  }

  button.known:hover:not(.marked)::before {
    outline: 3px solid var(--ink);
  }

  @media (prefers-reduced-motion: reduce) {
    .line {
      transition: none;
    }
  }
</style>
