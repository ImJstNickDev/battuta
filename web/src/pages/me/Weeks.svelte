<script lang="ts">
  import type { Snippet } from "svelte";
  import Ball from "../../look/Ball.svelte";
  import { staged } from "../../look/stage";
  import { LEAN, type Point, type Stage, trace } from "../../look/stairs";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import type { Week } from "./facts";
  import { dayName, inUnit, longDay, nextStep, speedWords } from "./say";

  interface Props {
    /** From the oldest to this one, without holes. */
    weeks: readonly Week[];
    /** As high as the white step: what the person does as a rule. Before there is one, it has a
     * height of its own and no other step beside it. */
    usual?: number | undefined;
    /** Nobody knows yet how high it is. */
    waiting?: boolean;
    /** What is on the white step. */
    children: Snippet;
  }

  const { weeks, usual, waiting = false, children }: Props = $props();

  let stage = $state.raw<Stage>();
  let inWindow = $state(innerHeight);

  const GAP = 6;
  /** The number of a week and its day need this much. */
  const LEAST = 62;
  /** The white step: the space bar needs this much. */
  const NARROWEST = 330;
  /** How much of the step still to come is in the window, at its foot. */
  const TAIL = 84;
  const begun = $derived(weeks.slice(weeks.findIndex(({ speed }) => speed !== undefined)));
  const highest = $derived(Math.max(usual ?? 0, ...begun.map(({ speed = 0 }) => speed)));
  const next = $derived(usual === undefined ? undefined : nextStep(highest));

  function draw({ width, height, margin, d }: Stage, alone: boolean) {
    const tall = Math.min(height, 0.6 * width + 160) - (alone ? 90 : 108) * d;
    const most = next?.speed ?? 1;
    // From zero, all of them: a step twice as high is twice as fast.
    const heightOf = (speed = 0) => Math.max(10, (tall * speed) / most);
    const wide = alone ? 0 : Math.max(NARROWEST, 480 * d);
    const tail = next && !alone ? TAIL * d : 0;
    const room = width - margin - wide - tail - LEAN * tall;
    const shown = begun.slice(-Math.max(1, Math.floor(room / (LEAST + GAP))));
    const each = Math.min(150 * d, Math.max(LEAST, room / Math.max(6, shown.length) - GAP));
    const ground = usual === undefined ? 0.86 * tall : heightOf(usual);
    // Tall steps lean out over the low ones: the first corner of all is at the margin.
    const first = Math.max(
      margin + (alone ? 0 : LEAN * ground - shown.length * (each + GAP)),
      ...shown.map(({ speed }, index) => margin + LEAN * heightOf(speed) - index * (each + GAP)),
    );
    const steps = shown.map((week, index) => ({
      ...week,
      x: first + index * (each + GAP),
      width: each,
      height: heightOf(week.speed),
    }));
    const x = first + shown.length * (each + GAP);
    const goal = {
      x,
      width: alone ? 0 : width - x - (next ? tail + GAP : -LEAN * ground),
      height: alone ? 0 : ground,
    };
    const from = alone ? x : x + goal.width + GAP;
    // On a phone it is there only if its number is.
    const later = next && width - from > (alone ? TAIL : 0) ? next : undefined;
    const tops = [
      ...steps.filter(({ speed }) => speed !== undefined),
      ...(alone ? [] : [{ ...goal, width: Math.min(goal.width, wide) }]),
    ].map((step): Point => [step.x - LEAN * step.height + step.width / 2, -step.height]);
    return {
      alone,
      steps,
      goal,
      later: later && {
        ...later,
        x: from,
        width: width - from + LEAN * heightOf(later.speed),
        height: heightOf(later.speed),
      },
      tops,
      rise: 46 * d,
      ball: tops.at(-1) ?? ([margin + 60 * d, 0] as const),
      // Down to its foot, where the button is.
      seen: Math.min(goal.width, width - x),
      number: Math.min(40 * d, 0.46 * each),
    };
  }

  const drawn = $derived.by(() => {
    if (!stage || waiting) return undefined;
    // With no room for four weeks beside it, or for its button, the white step has a line of its own.
    // The height of the window decides, not that of the drawing: it follows from what is decided here.
    const { steps, goal } = draw({ ...stage, height: inWindow }, false);
    const room = begun.length === 0 ? stage.width >= 640 : goal.width >= NARROWEST;
    const enough = room && steps.length >= Math.min(4, begun.length);
    return draw(stage, !enough);
  });
</script>

<svelte:window bind:innerHeight={inWindow} />

<div
  class="room"
  class:short={drawn?.alone}
  class:bare={drawn?.alone && drawn.steps.length === 0}
  {@attach staged((room) => (stage = room))}
>
  {#if drawn}
    <svg aria-hidden="true">
      {#each drawn.tops.slice(1) as top, index (index)}
        <path d={trace(drawn.tops[index] ?? top, top, drawn.rise)} />
      {/each}
    </svg>
    {#if drawn.steps.length > 0}
      <ol aria-label={m.me_weeks()} style:--number="{drawn.number}px">
        {#each drawn.steps as { day, speed, x, width, height } (day)}
          <li
            class="step"
            class:none={speed === undefined}
            style:left="{x}px"
            style:width="{width}px"
            style:height="{height}px"
          >
            {#if speed !== undefined && height > drawn.number + 16}
              <p aria-hidden="true">
                <b><Upright text={String(inUnit(speed))} /></b>
                {#if height > drawn.number + 36}<Upright text={dayName(day)} />{/if}
              </p>
            {/if}
            <span class="unseen">
              {longDay(day)}: {speed === undefined ? m.me_weeks_few() : speedWords(speed)}
            </span>
          </li>
        {/each}
      </ol>
    {/if}
    {#if !drawn.alone}
      <div
        class="step goal"
        style:left="{drawn.goal.x}px"
        style:width="{drawn.goal.width}px"
        style:height="{drawn.goal.height}px"
      >
        <div class="says" style:width="{drawn.seen}px">{@render children()}</div>
      </div>
    {/if}
    {#if drawn.later}
      {@const { speed, x, width, height } = drawn.later}
      <div
        class="step none"
        style:left="{x}px"
        style:width="{width}px"
        style:height="{height}px"
        style:--number="{drawn.number}px"
      >
        <p class="ahead" aria-hidden="true">
          <b><Upright text={String(inUnit(speed))} /></b>
          <Upright text={m.me_next_step()} />
        </p>
        <span class="unseen">{m.me_next_step()}: {speedWords(speed)}</span>
      </div>
    {/if}
    <Ball x={drawn.ball[0]} y={drawn.ball[1]} />
  {/if}
</div>
{#if drawn?.alone}
  <div class="alone goal"><div class="says">{@render children()}</div></div>
{/if}

<style>
  .room {
    position: relative;
    height: max(26rem, calc(var(--height) - 10.5rem - 130 * var(--d)));
    margin: 0 calc(-1 * var(--margin));
  }

  /* The steps stand on the white band below. */
  .room.short {
    height: 15rem;
    margin-bottom: -2.5rem;
  }

  .room.bare {
    height: calc(100 * var(--d));
  }

  svg {
    position: absolute;
    bottom: 0;
    left: 0;
    width: 1px;
    height: 1px;
    overflow: visible;
    fill: none;
    stroke: var(--done);
    stroke-width: calc(8 * var(--d));
  }

  .step {
    position: absolute;
    bottom: 0;
    background: var(--done);
    color: var(--on-done);
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  .none {
    background: var(--later);
    color: var(--ink);
  }

  .step p {
    padding-top: 0.5rem;
    font-size: max(1rem, calc(14 * var(--d)));
    line-height: 1.2;
    text-align: center;
    white-space: nowrap;
  }

  .step .ahead {
    width: min-content;
    padding-left: 1rem;
    text-align: left;
    white-space: normal;
  }

  b {
    display: block;
    font-size: var(--number);
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.1;
  }

  .goal {
    background: var(--strike);
    color: var(--on-strike);
  }

  /* A band from edge to edge, that leans as a step does. */
  .alone {
    position: relative;
    margin: 0 calc(-1 * var(--margin));
    padding: 0 3rem 0 clamp(3rem, 4.4vw, 4rem);
    transform: skewX(var(--lean));
  }

  .alone::before {
    position: absolute;
    z-index: -1;
    inset: 0 -50vw;
    background: inherit;
    content: "";
  }

  .says {
    --ink: var(--on-strike);

    display: grid;
    grid-template-rows: auto auto minmax(0, 1fr);
    gap: 0.5rem;
    max-width: max(44rem, calc(560 * var(--d)));
    height: 100%;
    padding: calc(20 * var(--d)) calc(40 * var(--d)) calc(28 * var(--d));
  }

  .says > :global(h2) {
    font-family: var(--titles);
    font-size: max(2rem, calc(62 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.05;
    text-wrap: balance;
  }

  /* At the foot, with one line above it or two. */
  .says > :global(button) {
    grid-row: 3;
    align-self: end;
  }

  .says > :global(p) {
    margin-bottom: 0.75rem;
    font-size: max(1.125rem, calc(23 * var(--d)));
  }

  @media (forced-colors: active) {
    .goal {
      outline: 2px solid CanvasText;
      outline-offset: -2px;
    }
  }
</style>
