<script lang="ts">
  import {
    type Finger,
    findKey,
    FINGER_NAMES,
    type Key,
    KEYS,
    REST_KEY,
    REST_LANE,
  } from "../data/keyboard";
  import type { Learner } from "../data/learner";
  import { laneAt, lanesOf, lineOf, turnOf } from "./geometry";

  interface Props {
    learner: Learner;
    /** Characters to point out, with the line that leads to them. */
    marked: readonly string[];
    /** On the typing page only the line that helps is drawn. */
    guide?: boolean;
    /** Letters to print even if the learner has not met them yet. */
    printed?: ReadonlySet<string>;
    /** Letters that can be opened. Without it, they are only drawn. */
    onchoose?: (character: string | undefined) => void;
    describe?: (character: string) => string;
  }

  const { learner, marked, guide = false, printed, onchoose, describe }: Props = $props();

  let width = $state(0);
  let height = $state(0);

  interface Way extends Pick<Key, "finger" | "lane" | "row"> {
    /** This finger holds a Shift key. */
    shift?: true;
  }
  /** Shift is no letter: its lane is the one that reaches the middle of the key. */
  const LEFT_SHIFT: Way = { finger: 0, lane: -1.9, row: 3, shift: true };
  const RIGHT_SHIFT: Way = { finger: 7, lane: 11.05, row: 3, shift: true };
  const FINGERS: Finger[] = [0, 1, 2, 3, 4, 5, 6, 7];
  /** Where the guide turns: one line at a time, so there is room for one only. */
  const TURN = 3.85;
  /** From the top of the first row to the lowest line. */
  const BOTTOM = $derived(guide ? 4.45 : 5.85);
  /** Smaller than this, in pixels, the keys of the guide could not be read. */
  const SMALLEST = 26;
  /** A line where no time is lost, and the one where most is. */
  const [THIN, THICK] = [0.09, 0.34];

  /** The keys to mark, with the character asked for: `:` is on the key of the full stop. */
  const asked = $derived(
    new Map(
      marked.flatMap((character) => {
        const key = findKey(character)?.key;
        return key ? [[key, character]] : [];
      }),
    ),
  );
  /**
   * What the fingers do for the marked keys, each of them once also in a pair like «gg».
   * Shift goes to the hand that is free.
   */
  const ways = $derived(
    [...new Set(marked)].flatMap((character): Way[] => {
      const found = findKey(character);
      if (!found) return [];
      if (!found.shift) return [found.key];
      return [found.key, found.key.finger < 4 ? RIGHT_SHIFT : LEFT_SHIFT];
    }),
  );

  const met = (key: Key) =>
    learner.letters.has(key.character) || asked.has(key) || printed?.has(key.character) === true;
  /** Where the fingers rest, for who has not met those letters yet. */
  const faint = (key: Key) => guide && !met(key) && REST_KEY.includes(key.character);
  const keys = $derived(
    KEYS.filter(
      (key) => key.row > 0 || (!guide && key.character === "ì" && met(key)) || asked.has(key),
    ),
  );

  /** The row of digits takes room only when one of its keys is there. */
  const top = $derived(keys.some((key) => key.row === 0) ? -0.5 : 0.45);
  /** On a phone the drawing is as wide as the window, and finger names are left out. */
  const narrow = $derived(width <= 780);
  // Never more than a quarter of the window under the slanted stripes.
  const unit = $derived(narrow ? width / 14.2 : Math.min(width / 18, height / (BOTTOM - top)));
  /** Distance of the keyboard from the left edge of the window, in key widths. */
  const offset = $derived(narrow || unit === 0 ? 0 : (width / unit - 15) / 2);
  /** Free room is shared above and below the drawing. */
  const start = $derived(unit > 0 ? top - 0.5 * (height / unit - BOTTOM + top) : top);

  /** Rows of the keys met on a lane, from the top. */
  const rowsOf = (lane: number) =>
    KEYS.filter((key) => key.lane === lane && met(key)).map((key) => key.row);

  interface Line {
    readonly finger: Finger;
    readonly lane: number;
    readonly path: string;
  }
  /** One line for each lane, from its highest letter to the edge: it shows between the letters. */
  const lines = $derived(
    FINGERS.flatMap((finger) =>
      lanesOf(finger).flatMap((lane): Line[] => {
        const [highest] = rowsOf(lane);
        if (highest === undefined) return [];
        return [{ finger, lane, path: lineOf(finger, lane, highest, edgeOf(finger)) }];
      }),
    ),
  );
  /** An unmet key with a line that goes through it. */
  const crossed = (key: Key) =>
    !met(key) &&
    !faint(key) &&
    (guide
      ? ways.some(({ lane, row }) => lane === key.lane && row < key.row)
      : rowsOf(key.lane).some((row) => row < key.row));

  /** How much slower the learner was some weeks ago. */
  const slower = $derived(learner.before ? learner.speed / learner.before.speed : 1);
  /** Time lost on a lane: how often each of its letters comes, times what it takes more than the average. */
  function lostOn(lane: number, slowness = 1): number {
    const letters = KEYS.filter((key) => key.lane === lane).flatMap(
      (key) => learner.letters.get(key.character) ?? [],
    );
    const pairs = [...learner.pairs.values()].filter(
      ({ character }) => findKey(character.slice(-1))?.key.lane === lane,
    );
    return [...letters, ...pairs].reduce(
      (sum, { share, time }) =>
        sum + share * Math.max(0, (slowness * (time ?? 0)) / learner.pace - 1),
      0,
    );
  }
  /** The most time lost on one lane, now or then. When everything goes the same, every line is thin. */
  const worst = $derived(Math.max(0.6, ...lines.map(({ lane }) => lostOn(lane, slower))));
  const thickness = (lane: number, slowness = 1) =>
    THIN + (THICK - THIN) * (lostOn(lane, slowness) / worst);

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
  {#if unit > (guide && !narrow ? SMALLEST : 0)}
    <svg
      aria-hidden="true"
      viewBox="{-offset} {start} {width / unit} {height / unit}"
      style:height="{height}px"
    >
      {#if guide}
        {#each ways as { finger, lane, row, shift } (lane)}
          <path class="way" d={lineOf(finger, lane, row, edgeOf(finger), TURN)} />
          {#if shift}
            {@const x = laneAt(lane, row)}
            <path class="tile" d="M{x - 0.54} 2.62h.76l.32 .76h-.76z" />
            <path class="arrow" d="M{x} 2.76l.26 .26h-.13v.22h-.26v-.22h-.13z" />
          {/if}
        {/each}
        {#if marked.includes(" ")}<path class="way" d="M{laneAt(2.6, 4)} 4H{laneAt(7.4, 4)}" />{/if}
      {:else}
        {#each lines as { lane, path } (lane)}
          <!-- A gain that nobody could see would look like a blurred edge. -->
          {#if learner.before?.when && thickness(lane, slower) > thickness(lane) + 0.03}
            <path class="then" stroke-width={thickness(lane, slower)} d={path} />
          {/if}
        {/each}
        {#each lines as { lane, path } (lane)}
          <path class="line" stroke-width={thickness(lane)} d={path} />
        {/each}
        <!-- From the key of today to its finger, over everything else. -->
        {#each ways as { finger, lane, row } (`${lane} ${row}`)}
          <path
            class="line marked"
            stroke-width={Math.max(...lanesOf(finger).map((own) => thickness(own)))}
            d={lineOf(finger, lane, row, edgeOf(finger))}
          />
        {/each}
      {/if}
    </svg>

    {#if !guide && learner.before?.when}
      <!-- Next to the first line on the left, where there are no letters. -->
      <p
        class="then"
        style:bottom="{height - (turnOf(0) - THICK / 2 - start) * unit}px"
        style:width="{(offset + laneAt(-1, 3.4)) * unit}px"
      >
        L’alone è di {learner.before.when.replaceAll(" ", "\u00a0")}
      </p>
    {/if}
    {#each FINGERS as finger (finger)}
      {#if guide ? isMarked(finger) : lines.some((line) => line.finger === finger)}
        <p
          class="finger"
          class:right={finger >= 4}
          class:marked={isMarked(finger)}
          style:top="{((guide ? TURN : turnOf(finger)) - start) * unit}px"
          style:min-height="{THICK * unit + 4}px"
        >
          <span
            >{FINGER_NAMES[finger].split(" ")[0]}<span class="unseen"
              >{finger < 4 ? " sinistro" : " destro"}</span
            ></span
          >
        </p>
      {/if}
    {/each}

    {#each keys as key (key.character)}
      {@const known = met(key)}
      <svelte:element
        this={onchoose ? "button" : "span"}
        class="key"
        class:known
        class:faint={faint(key)}
        class:marked={asked.has(key)}
        class:rest={rests.includes(key)}
        class:crossed={crossed(key)}
        class:wide={key.character === "m"}
        role={onchoose ? "button" : undefined}
        type={onchoose ? "button" : undefined}
        tabindex={onchoose ? -1 : undefined}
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
        {#if known || faint(key)}<span>{asked.get(key) ?? key.character}</span>{/if}
        {#if (key.character === "f" || key.character === "j") && !crossed(key)}
          <i class="ridge"></i>
        {/if}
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

  path.then {
    stroke: var(--then);
  }

  p.then {
    position: absolute;
    left: 0;
    padding: 0 0.5rem 0.375rem var(--margin);
    color: var(--soft);
    font-size: max(1rem, 0.86em);
    line-height: 1.25;
    text-wrap: balance;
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
    font-size: max(1rem, 0.86em);
    line-height: 1.2;
    translate: 0 -50%;
  }

  .narrow .finger,
  .narrow p.then {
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
    inset: 0.04em 0 0.06em;
    background: var(--ground);
    content: "";
  }

  .key > span {
    position: relative;
    margin-top: -0.12em;
  }

  .faint {
    color: var(--rest);
  }

  /* Leaning like the lines: it is the only angle in the drawing. */
  .marked::before {
    inset: 0.02em 0;
    background: var(--today);
    transform: skewX(22.62deg);
  }

  .marked.wide::before {
    inset: 0.02em -0.1em;
  }

  .marked {
    color: var(--ground);
  }

  .rest::before {
    position: absolute;
    inset: 0.04em 0.02em;
    border: max(2px, 0.05em) solid var(--today);
    background: var(--ground);
    transform: skewX(22.62deg);
    content: "";
  }

  .rest {
    color: var(--ink);
  }

  /* A key not met yet is a dot. */
  .key:not(.known, .faint, .rest)::before {
    width: 0.14em;
    height: 0.14em;
    border-radius: 50%;
    background: var(--rest);
    content: "";
  }

  /* A stop on the way: the line goes through it. */
  .key.crossed::before {
    width: 0.085em;
    height: 0.085em;
    background: var(--ground);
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
