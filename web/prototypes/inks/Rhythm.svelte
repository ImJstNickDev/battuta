<script lang="ts">
  import { cubicOut } from "svelte/easing";
  import { prefersReducedMotion, Tween } from "svelte/motion";
  import type { Report } from "../data/run";
  import { number, tenths } from "../data/words";
  import { draw, HEIGHT, SIDE } from "./letters";

  const { report }: { report: Report } = $props();

  /** A letter typed at the usual pace is as wide as it was on the sheet, on average. */
  const NATURAL = 470;
  const WEIGHT = 84;
  /** Room at the end of the longest line for its seconds. */
  const LABEL = 1700;
  /** Height of the bar below a corrected letter. */
  const MARK = HEIGHT + 60;
  /** In units of pace. Below, a letter could not be read; above, it would take the whole line. */
  const [SHORTEST, LONGEST] = [0.25, 4];

  let host: HTMLElement;
  let column = $state(0);
  let measured = $state(false);
  void document.fonts.load("100px Asap").then(() => (measured = true));

  /** Lines by letter: how much time each one took, in units of pace. */
  const lines = $derived(
    report.lines.map(({ text, start, times, seconds }) => ({
      text,
      seconds,
      cells: Array.from(text, (character, index) => {
        // Nothing came before the very first key: there is no time to show.
        const time = start + index === 0 ? report.pace : (times[index] ?? 0);
        return {
          character,
          share: Math.min(LONGEST, Math.max(SHORTEST, time / report.pace)),
          slip: report.slips.get(start + index),
          // The drawing is cut there: the time has to be written.
          wait: time > Math.max(LONGEST * report.pace, 1000) ? time : undefined,
        };
      }),
    })),
  );
  type Cell = (typeof lines)[number]["cells"][number];
  const total = (cells: readonly Cell[]) => cells.reduce((sum, { share }) => sum + share, 0);

  const rows = $derived.by(() => {
    if (column === 0 || !measured) return [];
    const room = (column / parseFloat(getComputedStyle(host).fontSize)) * 1000 - LABEL;
    const narrow = column < 640;
    // One scale for the whole page: a shorter line took less time.
    const longest = Math.max(...lines.map((line) => total(line.cells)));
    const scale = narrow ? NATURAL : Math.min(NATURAL, room / longest);
    return lines.flatMap(({ cells, seconds, text }) => {
      const parts = narrow ? wrap(cells, room / scale) : [cells];
      return parts.map((part, order) => ({
        cells: part,
        scale,
        // It is read once, however many rows it takes.
        text: order === 0 ? text : undefined,
        seconds: order === parts.length - 1 ? seconds : undefined,
      }));
    });
  });

  /** On a phone a line goes on below: letters squeezed into one row could not be read. */
  function wrap(cells: readonly Cell[], room: number): Cell[][] {
    const parts: Cell[][] = [];
    let word: Cell[] = [];
    let left = 0;
    cells.forEach((cell, index) => {
      word.push(cell);
      if (cell.character !== " " && index < cells.length - 1) return;
      if (total(word) > left) {
        parts.push([]);
        left = room;
      }
      parts.at(-1)?.push(...word);
      left -= total(word);
      word = [];
    });
    return parts;
  }

  const pencil = document.createElement("canvas").getContext("2d");
  const naturals = new Map<string, number>();
  /** Our letters are drawn smaller, so that both have the same height. */
  const RATIO = 0.934;
  /** Width of a character on the sheet that was typed. */
  function natural(character: string): number {
    if (!pencil) return NATURAL;
    let width = naturals.get(character);
    if (width === undefined) {
      pencil.font = "100px Asap";
      width = (pencil.measureText(character).width * 10) / RATIO;
      naturals.set(character, width);
    }
    return width;
  }

  /** From the page as it was typed to the page as it was timed. */
  const opening = new Tween(prefersReducedMotion.current ? 1 : 0, {
    delay: 350,
    duration: 1100,
    easing: cubicOut,
  });
  void opening.set(1);

  const drawn = $derived(
    rows.map((row) => {
      let x = 0;
      let [ink, red] = ["", ""];
      const waits: { x: number; time: number }[] = [];
      const misprints: { x: number; typed: string }[] = [];
      for (const { character, share, slip, wait } of row.cells) {
        const from = natural(character);
        const width = from + (share * row.scale - from) * opening.current;
        const path = draw(character, width, WEIGHT, x);
        if (!slip) {
          ink += path;
          if (wait) waits.push({ x, time: wait });
        } else {
          red += path;
          // The marks are those of the sheet, for whoever cannot tell red from ink.
          if (slip.corrected) red += `M${x + SIDE} ${MARK}h${width - 2 * SIDE}v50h${2 * SIDE - width}z`;
          else misprints.push({ x: x + width / 2, typed: slip.typed });
        }
        x += width;
      }
      return { text: row.text, seconds: row.seconds, width: x, ink, red, waits, misprints };
    }),
  );
</script>

<ol class="text" bind:this={host} bind:clientWidth={column}>
  {#each drawn as { text, seconds, width, ink, red, waits, misprints }, line (line)}
    <li>
      <svg
        viewBox="0 0 {width} {HEIGHT}"
        style:width="{width / 1000}em"
        style:height="{HEIGHT / 1000}em"
        role="img"
        aria-label={text}
        aria-hidden={text === undefined}
      >
        <path d={ink} />
        <path class="again" d={red} />
      </svg>
      {#each misprints as { x, typed }, index (index)}
        <b class="misprint" style:left="{x / 600}em">{typed === " " ? "spazio" : typed}</b>
      {/each}
      {#each waits as { x, time }, index (index)}
        <span class="wait soft" style:left="calc({x / 1000} * var(--em))">{tenths(time)} s</span>
      {/each}
      {#if seconds !== undefined}<span class="seconds soft">{number(seconds)} s</span>{/if}
    </li>
  {/each}
</ol>

<style>
  /* The same lines as on the sheet, so nothing jumps when it opens up. */
  ol {
    --em: calc(0.934 * var(--type));

    font-size: var(--em);
  }

  li {
    display: flex;
    position: relative;
    height: calc(1.7 * var(--type));
    line-height: 1;
  }

  svg {
    flex: none;
    overflow: visible;
    margin-top: calc(0.492 * var(--type));
    fill: var(--ink);
  }

  .again {
    fill: var(--red);
  }

  .seconds {
    margin: calc(1.211 * var(--type) - 0.8em) 0 0 1em;
    font-size: 0.9375rem;
    white-space: nowrap;
  }

  .misprint,
  .wait {
    position: absolute;
    white-space: nowrap;
  }

  /* In the same place as when it was typed. */
  .misprint {
    top: calc(1.5 * var(--type));
    translate: -50%;
  }

  .wait {
    top: calc(1.47 * var(--type));
    font-size: 0.8125rem;
  }
</style>
