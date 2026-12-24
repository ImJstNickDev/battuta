<script lang="ts">
  import type { Report } from "../data/run";
  import { duration, interval, number } from "../data/words";

  const { report }: { report: Report } = $props();

  let width = $state(0);
  let room = $state(0);
  /** Position in the text under the pointer. */
  let pointed = $state<number>();

  /** Share of the width given to the text, on the left. */
  const LABELS = 0.36;
  /** Height of the axis below the drawing. */
  const AXIS = 30;
  /** Width of an average character of the labels, with some room to spare. */
  const LETTER = 7.6;

  const count = $derived(report.arrivals.length);
  /** The same page at the learner's own pace, without a single stop. */
  const ideal = $derived((count * report.pace) / 1000);
  const longest = $derived(Math.max(report.seconds, ideal));
  const narrow = $derived(width < 640);
  const plot = $derived(narrow ? width : width * (1 - LABELS));

  /** Pixels per second and per keystroke. The learner's pace always falls 5 for every 12 across. */
  const across = $derived(Math.min(plot / longest, ((room - AXIS) * 12) / (5 * ideal)));
  const down = $derived(((5 / 12) * across * ideal) / count);
  const height = $derived(down * count);

  const arrival = (index: number) => report.arrivals[index] ?? 0;
  const x = (seconds: number) => seconds * across;
  const y = (index: number) => index * down;

  const path = $derived.by(() => {
    const steps = [`M0 ${y(1).toFixed(2)}`];
    for (let index = 1; index < count; index++) {
      const now = arrival(index);
      const pace = report.pace / 1000;
      // A long wait is a flat stretch, then the keystroke.
      if (now - arrival(index - 1) > 3 * pace) steps.push(`H${x(now - pace).toFixed(2)}`);
      steps.push(`L${x(now).toFixed(2)} ${y(index + 1).toFixed(2)}`);
    }
    return steps.join("");
  });

  const text = $derived(report.lines.map((line) => line.text).join(" "));

  function wordAt(index: number): string {
    const start = text.lastIndexOf(" ", index - 1) + 1;
    const end = text.indexOf(" ", Math.max(start, index));
    return text.slice(start, end === -1 ? undefined : end).replaceAll(/[^\p{L}\p{N}']/gu, "");
  }

  /** The longest waits, named by the word that came after them. */
  const waits = $derived(
    report.arrivals
      .map((now, index) => ({ index, now, wait: index > 0 ? now - arrival(index - 1) : 0 }))
      .filter(({ wait }) => wait * 1000 > Math.max(3 * report.pace, 800))
      .toSorted((a, b) => b.wait - a.wait)
      .slice(0, narrow ? 1 : 3)
      .map(({ index, now, wait }) => {
        const label = `${wordAt(index)}, ${interval(wait * 1000)}`;
        const left = Math.min(x(now - wait) + 5, plot - label.length * LETTER);
        // The line falls to the right: its highest point is over the first letter.
        const above = report.arrivals.findIndex((each) => x(each) >= left);
        return { index, label, left, top: y(Math.min(index, above)) - 14 };
      }),
  );

  const step = $derived([1, 2, 5, 10, 20, 30, 60, 120, 300].find((each) => x(each) > 90) ?? 600);
  const ticks = $derived(
    Array.from({ length: Math.floor(longest / step) + 1 }, (_, index) => index * step),
  );

  function onpointermove(event: PointerEvent & { currentTarget: SVGSVGElement }): void {
    const time = (event.clientX - event.currentTarget.getBoundingClientRect().left) / across;
    const next = report.arrivals.findIndex((each) => each >= time);
    pointed = time < 0 || next < 0 ? undefined : next;
  }
</script>

<div class="timetable" bind:clientWidth={width} bind:clientHeight={room}>
  {#if !narrow}
    <ol lang="it" aria-hidden="true">
      {#each report.lines as line (line.start)}
        <li style:top="{y(line.start)}px" style:width="{LABELS * 97}%">{line.text}</li>
      {/each}
    </ol>
  {/if}
  {#if width > 0 && room > AXIS}
    <svg
      aria-hidden="true"
      width={plot}
      height={height + AXIS}
      style:left="{narrow ? 0 : LABELS * 100}%"
      {onpointermove}
      onpointerleave={() => (pointed = undefined)}
    >
      <!-- From each line of text to the moment it was started. -->
      {#each report.lines as line (line.start)}
        <line class="row" x2={x(arrival(line.start))} y1={y(line.start)} y2={y(line.start)} />
      {/each}
      <line class="ideal" x2={x(ideal)} y2={height} />
      <path class="run" pathLength="1" d={path} />
      {#each report.slips as [index, { corrected }] (index)}
        {@const place = x(arrival(index))}
        {#if corrected}
          <line class="joint" x1={place} x2={place} y1={y(index + 1) - 9} y2={y(index + 1) + 9} />
        {:else}
          <line class="cut" x1={place - 3} x2={place + 3} y1={y(index + 1) + 8} y2={y(index + 1) - 8} />
        {/if}
      {/each}
      {#if pointed === undefined}
        <!-- The room above the line is always free. -->
        {#each waits as { index, label, left, top } (index)}
          <text x={left} y={top}>{label}</text>
        {/each}
        <text class="late soft" x={x(ideal) - 46} y={height - 7}>senza fermarti</text>
        {#each ticks as tick (tick)}
          <text class="soft" x={x(tick)} y={height + AXIS - 6}>{number(tick)}{tick === 0 ? " s" : ""}</text>
        {/each}
      {:else}
        {@const place = x(arrival(pointed))}
        <line class="pointer" x1={place} x2={place} y1={y(pointed + 1)} y2={height + 4} />
        <text class:late={place > plot * 0.8} x={place} y={height + AXIS - 6}>
          {wordAt(pointed)}, dopo {duration(arrival(pointed))}
        </text>
      {/if}
    </svg>
  {/if}
  <table class="unseen">
    <caption>Il tempo di ogni riga</caption>
    <thead><tr><th>Riga</th><th>Secondi</th></tr></thead>
    <tbody>
      {#each report.lines as line (line.start)}
        <tr><td lang="it">{line.text}</td><td>{number(line.seconds)}</td></tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .timetable {
    position: relative;
    min-height: 11rem;
  }

  li {
    position: absolute;
    left: 0;
    overflow: hidden;
    color: var(--soft);
    font-size: min(0.86em, 1.17vw);
    line-height: 1.3;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  svg {
    position: absolute;
    top: 0;
    overflow: visible;
  }

  .run {
    fill: none;
    stroke: var(--today);
    stroke-linejoin: round;
    stroke-width: 7;
    stroke-dasharray: 1;
    animation: draw 1.1s cubic-bezier(0.3, 0, 0.2, 1) backwards;
  }

  @keyframes draw {
    from {
      stroke-dashoffset: 1;
    }
  }

  .row,
  .pointer {
    stroke: color-mix(in oklab, var(--ink) 24%, var(--ground));
  }

  .pointer {
    stroke: var(--ink);
  }

  .ideal {
    stroke: var(--rest);
    stroke-width: 2;
  }

  .joint {
    stroke: var(--ink);
    stroke-width: 3;
  }

  .cut {
    stroke: var(--ground);
    stroke-width: 6;
  }

  text {
    fill: var(--ink);
    font-size: 0.86em;
  }

  .late {
    text-anchor: end;
  }

  text.soft {
    fill: var(--soft);
  }

  @media (prefers-reduced-motion: reduce) {
    .run {
      animation: none;
    }
  }
</style>
