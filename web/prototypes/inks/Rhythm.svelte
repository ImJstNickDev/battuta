<script lang="ts">
  import { cubicOut } from "svelte/easing";
  import { prefersReducedMotion, Tween } from "svelte/motion";
  import { longWaits, type Report } from "../data/run";
  import { spoken } from "../data/spoken";
  import { number, tenths } from "../data/words";
  import { wrap } from "../data/wrap";
  import { draw, HEIGHT, SIDE } from "./letters";

  const { report }: { report: Report } = $props();

  const WEIGHT = 78;
  /** Room at the end of the longest line for its seconds. */
  const LABEL = 1700;
  /** The bar below a corrected letter: its top, how thick it is, and the longest it gets. */
  const [MARK, THICK, LONG] = [HEIGHT + 55, 85, 460];
  /**
   * In units of pace: up to here a letter is as wide as on the sheet, because the usual
   * differences say nothing and make a page hard to read; above, it is as wide as at the end.
   */
  const [SLOW, LONGEST] = [1.3, 4.5];
  /** What each unit of pace adds, and what it has to add before the other letters are squeezed. */
  const [MOST, LEAST] = [560, 380];

  let host: HTMLElement;
  let column = $state(0);
  let measured = $state(false);
  void document.fonts.load("100px Asap").then(() => (measured = true));

  const written = $derived(longWaits(report));
  /** Lines by letter: how much time each one took, in units of pace. */
  const lines = $derived(
    report.lines.map((line) => ({
      line,
      cells: Array.from(line.text, (character, index) => {
        // Nothing came before the very first key: there is no time to show.
        const time = line.start + index === 0 ? report.pace : (line.times[index] ?? 0);
        return {
          character,
          share: Math.min(LONGEST, time / report.pace),
          slip: report.slips.get(line.start + index),
          wait: written.has(line.start + index) ? time : undefined,
        };
      }),
    })),
  );
  type Cell = (typeof lines)[number]["cells"][number];

  const pencil = document.createElement("canvas").getContext("2d");
  const naturals = new Map<string, number>();
  /** Our letters are drawn smaller, so that both have the same height. */
  const RATIO = 0.934;
  /** Width of a character on the sheet that was typed. */
  function natural(character: string): number {
    if (!pencil) return 500;
    let width = naturals.get(character);
    if (width === undefined) {
      pencil.font = "100px Asap";
      width = (pencil.measureText(character).width * 10) / RATIO;
      naturals.set(character, width);
    }
    return width;
  }

  interface Scale {
    /** Part of its width on the sheet that every letter keeps. */
    readonly base: number;
    /** What each unit of pace adds to a slow one. */
    readonly step: number;
  }
  const widthOf = ({ character, share }: Cell, { base, step }: Scale) =>
    base * natural(character) + step * Math.max(0, share - SLOW);
  const total = (cells: readonly Cell[], scale: Scale) =>
    cells.reduce((sum, cell) => sum + widthOf(cell, scale), 0);

  /** One scale for the whole page, so that two letters can be compared wherever they are. */
  function fit(room: number): Scale {
    let scale = { base: 1, step: 0 };
    for (const base of [1, 0.95, 0.9, 0.86]) {
      const steps = lines.map(({ cells }) => {
        const free = room - total(cells, { base, step: 0 });
        return Math.max(0, free) / Math.max(1e-6, total(cells, { base: 0, step: 1 }));
      });
      scale = { base, step: Math.min(MOST, ...steps) };
      if (scale.step >= LEAST) break;
    }
    return scale;
  }

  const rows = $derived.by(() => {
    if (column === 0 || !measured) return [];
    const room = (column / parseFloat(getComputedStyle(host).fontSize)) * 1000 - LABEL;
    const narrow = column < 640;
    const scale = narrow ? { base: 1, step: LEAST } : fit(room);
    return lines.flatMap(({ cells, line }) => {
      // On a phone a line goes on below: squeezed into one row, it could not be read.
      const parts = narrow ? wrap(cells, (cell) => widthOf(cell, scale), room) : [cells];
      return parts.map((part, order) => ({
        cells: part,
        scale,
        // It is read once, however many rows it takes.
        words: order === 0 ? spoken(line, report) : undefined,
        seconds: order === parts.length - 1 ? line.seconds : undefined,
      }));
    });
  });

  /** From the page as it was typed to the page as it was timed. */
  const opening = new Tween(prefersReducedMotion.current ? 1 : 0, {
    delay: 350,
    duration: 1100,
    easing: cubicOut,
  });
  void opening.set(1);

  const drawn = $derived(
    rows.map(({ cells, scale, words, seconds }) => {
      let x = 0;
      let [ink, red] = ["", ""];
      const waits: { x: number; time: number }[] = [];
      const misprints: { x: number; typed: string }[] = [];
      for (const cell of cells) {
        const { character, slip, wait } = cell;
        const from = natural(character);
        const width = from + (widthOf(cell, scale) - from) * opening.current;
        const path = draw(character, width, WEIGHT, x);
        if (!slip) ink += path;
        else {
          red += path;
          // The marks are those of the sheet, for whoever cannot tell red from ink.
          if (slip.corrected) {
            const long = Math.min(LONG, width - 2 * SIDE);
            red += `M${x + (width - long) / 2} ${MARK}h${long}v${THICK}h${-long}z`;
          } else misprints.push({ x: x + width / 2, typed: slip.typed });
        }
        if (wait && (slip?.corrected ?? true)) waits.push({ x, time: wait });
        x += width;
      }
      return { words, seconds, width: x, ink, red, waits, misprints };
    }),
  );
</script>

<ol class="text" bind:this={host} bind:clientWidth={column}>
  {#each drawn as { words, seconds, width, ink, red, waits, misprints }, line (line)}
    <li>
      {#if words}<span class="unseen">{words}</span>{/if}
      <svg
        viewBox="0 0 {width} {HEIGHT}"
        style:width="{width / 1000}em"
        style:height="{HEIGHT / 1000}em"
        aria-hidden="true"
      >
        <path d={ink} />
        <path class="again" d={red} />
      </svg>
      {#each misprints as { x, typed }, index (index)}
        <b class="misprint" class:tray={typed === " "} style:left="{x / 600}em" aria-hidden="true"
          >{typed === " " ? "" : typed}</b
        >
      {/each}
      {#each waits as { x, time }, index (index)}
        <span class="wait" style:left="calc({x / 1000} * var(--em))" aria-hidden="true"
          >{tenths(time)} s</span
        >
      {/each}
      {#if seconds !== undefined}
        <span class="seconds soft" aria-hidden="true">{number(seconds)} s</span>
      {/if}
    </li>
  {/each}
</ol>

<style>
  /* The same lines as on the sheet, so nothing jumps when it opens up. */
  ol.text {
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
    font-size: max(0.9375rem, 0.36em);
    white-space: nowrap;
  }

  .misprint,
  .wait {
    position: absolute;
    white-space: nowrap;
  }

  /* In the same place as when it was typed. */
  .misprint {
    top: calc(1.38 * var(--type));
    translate: -50%;
  }

  .misprint.tray {
    width: 0.8em;
    height: 0.3em;
    margin-top: 0.35em;
    border: solid;
    border-width: 0 0.12em 0.12em;
  }

  .wait {
    top: calc(1.53 * var(--type));
    font-size: max(0.9375rem, 0.36em);
  }
</style>
