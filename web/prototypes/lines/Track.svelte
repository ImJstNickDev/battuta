<script lang="ts">
  import type { Report } from "../data/run";
  import { wrap } from "../data/wrap";

  const { report }: { report: Report } = $props();

  /** Thickness at the usual pace, and its limits, in thousandths of the type size. */
  const [USUAL, THINNEST, THICKEST] = [140, 24, 330];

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

  const rows = $derived.by(() => {
    if (!measured || column === 0) return report.lines.map(({ text }) => ({ text, cells: [] }));
    const room = (column / parseFloat(getComputedStyle(host).fontSize)) * 1000;
    return report.lines.flatMap(({ text, times, start }) => {
      // One key says little: a letter leans on its two neighbours.
      const speeds = Array.from(text, (_, index) => {
        const time = start + index === 0 ? report.pace : (times[index] ?? 0);
        return report.pace / Math.max(1, time);
      });
      const cells = Array.from(text, (character, index) => {
        const [before = 1, own = 1, after = 1] = [index - 1, index, index + 1].map(
          (place) => speeds[place] ?? speeds[index],
        );
        const thick = USUAL * ((before + 2 * own + after) / 4) ** 1.4;
        return {
          character,
          width: widthOf(character),
          thick: Math.min(THICKEST, Math.max(THINNEST, thick)),
          slip: report.slips.get(start + index),
        };
      });
      // On a phone a line goes on below.
      const parts = column < 640 ? wrap(cells, ({ width }) => width, room) : [cells];
      return parts.map((part) => {
        let x = 0;
        const placed = part.map((cell) => {
          const at = x;
          x += cell.width;
          return Object.assign(cell, { x: at });
        });
        return { text: part.map(({ character }) => character).join(""), cells: placed };
      });
    });
  });

  type Placed = (typeof rows)[number]["cells"][number];

  /** The line breaks at a mistake: each piece is drawn on its own. */
  function pieces(cells: readonly Placed[]): Placed[][] {
    const found: Placed[][] = [[]];
    for (const cell of cells) {
      if (cell.slip) found.push([]);
      else found.at(-1)?.push(cell);
    }
    return found.filter((piece) => piece.length > 0);
  }

  /** Flat on top, and as thick below as the hand was quick. */
  function outline(piece: readonly Placed[]): string {
    const first = piece[0];
    const last = piece.at(-1);
    if (!first || !last) return "";
    const points = [
      [first.x, first.thick] as const,
      ...piece.map(({ x, width, thick }) => [x + width / 2, thick] as const),
      [last.x + last.width, last.thick] as const,
    ].toReversed();
    let path = `M${Math.round(first.x)} 0H${Math.round(last.x + last.width)}V${Math.round(last.thick)}`;
    points.forEach(([x, y], index) => {
      const [fromX, fromY] = points[index - 1] ?? [x, y];
      const middle = Math.round((fromX + x) / 2);
      path += `C${middle} ${Math.round(fromY)} ${middle} ${Math.round(y)} ${Math.round(x)} ${Math.round(y)}`;
    });
    return `${path}Z`;
  }
</script>

<ol class="text" lang="it" bind:this={host} bind:clientWidth={column}>
  {#each rows as { text, cells }, row (row)}
    {@const width = cells.reduce((sum, cell) => sum + cell.width, 0)}
    <li>
      <span>{text}</span>
      {#if width > 0}
        <svg
          aria-hidden="true"
          viewBox="0 0 {width} {THICKEST}"
          style:width="{width / 1000}em"
          style:height="{THICKEST / 1000}em"
        >
          {#each pieces(cells) as piece, index (index)}<path d={outline(piece)} />{/each}
        </svg>
      {/if}
      {#each cells as { x, width: wide, slip } (x)}
        {#if slip && !slip.corrected}
          <b style:left="{(x + wide / 2) / 560}em">{slip.typed === " " ? "spazio" : slip.typed}</b>
        {/if}
      {/each}
    </li>
  {/each}
</ol>

<style>
  li {
    position: relative;
    height: 1.78em;
    white-space: nowrap;
  }

  svg {
    position: absolute;
    top: 1.5em;
    left: 0;
    fill: var(--ink);
    animation: draw 1.1s cubic-bezier(0.3, 0, 0.2, 1) 0.2s backwards;
  }

  @keyframes draw {
    from {
      clip-path: inset(0 100% 0 0);
    }

    to {
      clip-path: inset(0);
    }
  }

  b {
    position: absolute;
    top: calc(1.42 * var(--type));
    font-size: 0.56em;
    font-weight: 700;
    line-height: 1;
    translate: -50%;
  }

  @media (prefers-reduced-motion: reduce) {
    svg {
      animation: none;
    }
  }
</style>
