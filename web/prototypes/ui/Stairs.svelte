<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import Ball from "./Ball.svelte";
  import { staged } from "./stage";
  import { during, LEAN, mix, play, shiftOf, type Stage, stairs, topOf, trace } from "./stairs";

  interface Props {
    count: number;
    /** The wide step, where the ball stands: -1 is before the first. */
    here: number;
    /** Where the ball jumps from, when it has just moved on. */
    from?: number | undefined;
    /** Without the ball these are the steps of another day. */
    ball?: boolean;
    /** The steps up to here are done, when the ball is not here to say it. */
    behind?: number;
    tempo?: number;
    /** Something comes before the first step: the ball has a way behind it. */
    behindFirst?: boolean;
    /** Height that the wide step needs, and how much of the last one is in sight, in design pixels. */
    need?: number;
    tail?: number;
    /** `seen` is how much of the step is in the window, at its top. */
    step: Snippet<[index: number, state: "done" | "now" | "later", seen: number]>;
  }

  const {
    count,
    here,
    from,
    ball = true,
    behind = here,
    tempo = 0,
    behindFirst = true,
    need,
    tail,
    step,
  }: Props = $props();

  let stage = $state.raw<Stage>();
  // svelte-ignore state_referenced_locally
  let place = $state(from ?? here);
  /** How much of the jump is done. */
  let share = $state(0);

  const smooth = $derived(share * share * (3 - 2 * share));
  const steps = $derived.by(() => {
    if (!stage) return [];
    const now = stairs(count, place, stage, need, tail);
    return share > 0 ? mix(now, stairs(count, here, stage, need, tail), smooth) : now;
  });
  const shift = $derived.by(() => {
    if (!stage) return 0;
    const [now, next] = [shiftOf(steps, place, stage), shiftOf(steps, here, stage)];
    return now + (next - now) * smooth;
  });
  const rise = $derived(96 * (stage?.d ?? 1));
  /** The ball comes in from the left edge. */
  const entry = $derived([-110 * (stage?.d ?? 1), -0.72 * (steps[0]?.height ?? 0)] as const);
  const tops = $derived(stage ? steps.map((one) => topOf(one, stage as Stage)) : []);
  const [x, y] = $derived(
    share > 0 ? during(tops[place] ?? entry, tops[here] ?? entry, rise, share) : (tops[place] ?? entry),
  );

  const stateOf = (index: number) => {
    if (!ball) return index <= behind ? "done" : "later";
    if (index === place && place === here) return "now";
    return index <= place ? "done" : "later";
  };

  onMount(() => {
    if (place === here) return;
    let stop: (() => void) | undefined;
    const waiting = setTimeout(() => {
      stop = play(620, (done) => {
        share = done;
        if (done === 1) [place, share] = [here, 0];
      });
    }, 320);
    return () => {
      clearTimeout(waiting);
      stop?.();
    };
  });
</script>

<div class="stairs" {@attach staged((room) => (stage = room))}>
  {#if stage}
    <div class="strip" style:transform="translateX({-shift}px)" style:--narrow="{Math.min(...steps.map(({ width }) => width))}px">
      <svg class="jumps" aria-hidden="true">
        {#each tops as top, index (index)}
          {#if index > 0 || behindFirst}
            <path class={stateOf(index) === "later" ? "later" : ""} d={trace(tops[index - 1] ?? entry, top, rise)} />
          {/if}
        {/each}
        {#if share > 0}<path d={trace(tops[place] ?? entry, tops[here] ?? entry, rise, share)} />{/if}
      </svg>
      <ol>
        {#each steps as { x: left, width, height }, index (index)}
          {@const state = stateOf(index)}
          <li
            class="step {state}"
            aria-current={state === "now" ? "step" : undefined}
            style:left="{left}px"
            style:width="{width}px"
            style:height="{height}px">{@render step(index, state, Math.min(width, stage.width - left + LEAN * height + shift))}</li
          >
        {/each}
      </ol>
      {#if ball}<Ball {x} {y} tempo={share > 0 || place !== here ? 0 : tempo} />{/if}
    </div>
  {/if}
</div>

<style>
  .stairs {
    position: relative;
    min-width: 0;
    min-height: 0;
  }

  .strip {
    position: absolute;
    inset: auto 0 0;
    height: 0;
  }

  .jumps {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: visible;
    fill: none;
    stroke: var(--done);
    stroke-width: calc(8 * var(--d));
  }

  .later {
    stroke: var(--later);
  }

  /* Everything inside leans too: what is written has to stand up again. */
  .step {
    position: absolute;
    bottom: 0;
    background: var(--later);
    color: var(--ink);
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
    transition: background-color 160ms;
  }

  .step.done {
    background: var(--done);
    color: var(--on-done);
  }

  .step.now {
    z-index: 1;
    background: var(--strike);
    color: var(--on-strike);
  }
</style>
