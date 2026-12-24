<script lang="ts">
  import type { Report } from "../data/run";
  import { spoken } from "../data/spoken";
  import { number, tenths } from "../data/words";
  import { wrap } from "../data/wrap";

  const { report }: { report: Report } = $props();

  /** Thickness of the line, in thousandths of the type size: at the usual pace, and at most. */
  const [USUAL, THICKEST] = [70, 330];
  /** What it grows by for each time the usual pace, from a little above it. */
  const [GROWTH, FROM] = [160, 1.2];
  /** The sides lean like the lines of the keyboard. */
  const LEAN = 5 / 12;
  /** White on each side of a mistake that was corrected. */
  const CUT = 40;
  /** How many waits have their seconds written: the longest of the page. */
  const WAITS = 5;
  /** Below a thinner line there is room for a number: how wide it is, and its distance. */
  const [THIN, NUMBER, GAP] = [130, 1050, 120];
  /** Room for the seconds at the end of a line, in pixels. */
  const END = 52;

  let measured = $state(false);
  void document.fonts.load('100px "Atkinson Next"').then(() => (measured = true));

  const pencil = document.createElement("canvas").getContext("2d");
  /** Width of a character, in thousandths of the type size. */
  function widthOf(character: string): number {
    if (!pencil) return 500;
    pencil.font = '100px "Atkinson Next"';
    return pencil.measureText(character).width * 10;
  }

  let host: HTMLElement;
  let column = $state(0);

  const longest = $derived(
    report.lines
      .flatMap(({ times }) => times)
      .filter((time) => time > 3 * report.pace)
      .toSorted((a, b) => b - a)
      .slice(0, WAITS),
  );

  const total = (cells: readonly { readonly width: number }[]) =>
    cells.reduce((sum, { width }) => sum + width, 0);

  const rows = $derived.by(() => {
    if (!measured || column === 0) {
      return report.lines.map((line) => ({ text: line.text, words: "", seconds: undefined, cells: [] }));
    }
    const size = parseFloat(getComputedStyle(host).fontSize) / 1000;
    const [room, short] = [column / size, (column - END) / size];
    return report.lines.flatMap((line) => {
      const cells = Array.from(line.text, (character, index) => {
        // Nothing came before the very first key: there is no time to show.
        const time = line.start + index === 0 ? report.pace : (line.times[index] ?? 0);
        return {
          character,
          width: widthOf(character),
          thick: Math.min(THICKEST, USUAL + GROWTH * Math.max(0, time / report.pace - FROM)),
          slip: report.slips.get(line.start + index),
          wait: longest.includes(time) ? time : undefined,
        };
      });
      // On a phone a line goes on below, and its last row leaves room for the seconds.
      let parts = [cells];
      if (column < 700) {
        parts = wrap(cells, ({ width }) => width, room);
        if (total(parts.at(-1) ?? []) > short) parts = wrap(cells, ({ width }) => width, short);
      }
      return parts.map((part, order) => {
        let x = 0;
        const placed = part.map((cell) => {
          const at = x;
          x += cell.width;
          return Object.assign(cell, { x: at });
        });
        return {
          text: part.map(({ character }) => character).join(""),
          words: order === 0 ? spoken(line, report) : "",
          seconds: order === parts.length - 1 ? line.seconds : undefined,
          cells: placed,
        };
      });
    });
  });

  type Placed = (typeof rows)[number]["cells"][number];

  /**
   * The seconds go below the line, right after the thick part that they measure, or right
   * before it. Where neither place is free, the thickness is enough.
   */
  function labels(cells: readonly Placed[]): { wait: number; left: number }[] {
    const taken = cells
      .filter(({ thick, slip }) => thick > THIN || slip?.corrected === false)
      .map(({ x, width, thick }) => [x, x + width + thick * LEAN] as const);
    return cells.flatMap(({ x, width, thick, wait }) => {
      if (wait === undefined) return [];
      const left = [x + width + thick * LEAN + GAP, x - GAP - NUMBER].find(
        (from) => from >= 0 && taken.every(([start, end]) => end <= from || start >= from + NUMBER),
      );
      if (left === undefined) return [];
      taken.push([left, left + NUMBER]);
      return [{ wait, left: left / 1000 }];
    });
  }

  /**
   * One step for each letter, flat on top. The line breaks at a mistake: a corrected one
   * stands alone, one that was left there gives its place to the letter that was typed.
   */
  const outline = (cells: readonly Placed[]) =>
    cells
      .filter(({ slip }) => slip?.corrected ?? true)
      .map(({ x, width, thick, slip }) => {
        const cut = slip ? CUT : 0;
        const [from, to] = [Math.round(x + cut), Math.round(x + width - cut)];
        const [down, side] = [Math.round(thick), Math.round(thick * LEAN)];
        return `M${from} 0H${to}l${side} ${down}H${from + side}z`;
      })
      .join("");
</script>

<ol class="text" lang="it" bind:this={host} bind:clientWidth={column}>
  {#each rows as { text, words, seconds, cells }, row (row)}
    {@const width = total(cells)}
    <li>
      {#if words}<span class="unseen">{words}</span>{/if}
      <span aria-hidden="true">{text}</span>
      {#if width > 0}
        <svg
          aria-hidden="true"
          viewBox="0 0 {width} {THICKEST}"
          style:width="{width / 1000}em"
          style:height="{THICKEST / 1000}em"
        >
          <path d={outline(cells)} />
        </svg>
      {/if}
      {#each cells as { x, width: wide, slip } (x)}
        {#if slip && !slip.corrected}
          <b class:blank={slip.typed === " "} style:left="{(x + wide / 2) / 560}em" aria-hidden="true"
            >{slip.typed === " " ? "" : slip.typed}</b
          >
        {/if}
      {/each}
      {#each labels(cells) as { wait, left } (left)}
        <span class="wait" style:left="calc({left} * var(--type))" aria-hidden="true"
          >{tenths(wait)} s</span
        >
      {/each}
      {#if seconds !== undefined}
        <span class="seconds soft" style:left="calc({width / 1000} * var(--type) + 1em)" aria-hidden="true"
          >{number(seconds)} s</span
        >
      {/if}
    </li>
  {/each}
</ol>

<style>
  li {
    position: relative;
    height: 1.78em;
    white-space: nowrap;
  }

  /* On the same level as the line of the page that was typed. */
  svg {
    position: absolute;
    top: 1.49em;
    left: 0;
    overflow: visible;
    fill: var(--ink);
    animation: draw 1.1s cubic-bezier(0.3, 0, 0.2, 1) 0.2s backwards;
  }

  @keyframes draw {
    from {
      clip-path: inset(0 100% 0 0);
    }

    to {
      clip-path: inset(0 -1em 0 0);
    }
  }

  b {
    position: absolute;
    top: calc(1.3 * var(--type));
    font-size: 0.56em;
    font-weight: 700;
    line-height: 1;
    translate: -50%;
  }

  b.blank {
    width: 0.8em;
    height: 0.3em;
    margin-top: 0.35em;
    border: solid;
    border-width: 0 0.12em 0.12em;
  }

  .wait,
  .seconds {
    position: absolute;
    font-size: max(0.9375rem, 0.36em);
    line-height: 1;
  }

  .wait {
    top: calc(1.6 * var(--type));
  }

  .seconds {
    top: calc(1.23 * var(--type) - 0.8em);
  }

  @media (prefers-reduced-motion: reduce) {
    svg {
      animation: none;
    }
  }
</style>
