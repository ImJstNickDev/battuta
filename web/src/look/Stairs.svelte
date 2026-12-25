<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import Ball from "./Ball.svelte";
  import { staged } from "./stage";
  import { endOf, LEAN, mix, play, shiftOf, type Stage, stairs, topOf, trace } from "./stairs";
  import { flight } from "./trail.svelte";

  interface Props {
    count: number;
    /** The wide step, where the ball stands: -1 is before the first. */
    here: number;
    /** Where the ball jumps from, when it has just moved on. */
    from?: number | undefined;
    /** It touches every step on its way, and does not fly over them. */
    climb?: boolean;
    /** Without the ball these are the steps of another day. */
    ball?: boolean;
    /** The steps up to here are done, when the ball is not here to say it. */
    behind?: number;
    tempo?: number;
    /** Something comes before the first step: the ball has a way behind it. */
    behindFirst?: boolean;
    /** A step that nobody has to climb: the way goes past it. */
    aside?: number;
    /** Height that the wide step needs, and how much of the last one is in sight, in design pixels. */
    need?: number;
    tail?: number;
    /** How wide the others can be: a few steps fill the window too. */
    widest?: number;
    /** `seen` is how much of the step is in the window, at its top. */
    step: Snippet<[index: number, state: "done" | "now" | "later", seen: number]>;
  }

  const {
    count,
    here,
    from,
    climb = false,
    ball = true,
    behind = here,
    tempo = 0,
    behindFirst = true,
    aside = -1,
    need,
    tail,
    widest,
    step,
  }: Props = $props();

  let stage = $state.raw<Stage>();
  let list = $state<HTMLElement>();
  // svelte-ignore state_referenced_locally
  const start = from ?? here;
  let place = $state(start);
  /** Where the ball touches, one step after the other. */
  const way = $derived.by(() => {
    const hop = climb ? Math.sign(here - start) : here - start;
    if (hop === 0) return [here];
    return Array.from({ length: (here - start) / hop + 1 }, (_, jump) => start + jump * hop);
  });
  /** Jumps done: from 1 to 2 the ball has landed, and its trail goes away. */
  let clock = $state(0);
  /** How much of this jump is done. */
  const share = $derived(place === here ? 0 : clock % 1);
  /** Where it ends. */
  const next = $derived(way[way.indexOf(place) + 1] ?? here);

  const smooth = $derived(share * share * (3 - 2 * share));
  const steps = $derived.by(() => {
    if (!stage) return [];
    const now = stairs(count, place, stage, need, tail, aside, widest);
    return share > 0 ? mix(now, stairs(count, next, stage, need, tail, aside, widest), smooth) : now;
  });
  /** The wide step once the ball is on it: what is written there can have its place before. */
  const goal = $derived(stage && stairs(count, here, stage, need, tail, aside)[here]);
  const shift = $derived.by(() => {
    if (!stage) return 0;
    const [now, then] = [shiftOf(steps, place, stage), shiftOf(steps, next, stage)];
    return now + (then - now) * smooth;
  });
  /** How far somebody has moved the steps by hand, when the window is too narrow for all of them. */
  let pan = $state(0);
  const most = $derived.by(() => {
    const [last, room] = [steps.at(-1), stage];
    return last && room ? Math.max(shift, endOf(last, room)) : 0;
  });
  const moved = $derived(Math.max(0, Math.min(most, shift + pan)));
  const rise = $derived(96 * (stage?.d ?? 1));
  /** The ball comes in from the left edge. */
  const entry = $derived([-110 * (stage?.d ?? 1), -0.72 * (steps[0]?.height ?? 0)] as const);
  const tops = $derived(stage ? steps.map((one) => topOf(one, stage as Stage)) : []);
  const { during, trace: draw, trail, Show } = $derived(flight());
  const jumps = $derived(
    way.slice(1).map(
      (to, index) => (done: number) =>
        during(tops[way[index] ?? start] ?? entry, tops[to] ?? entry, rise, done),
    ),
  );
  const [x, y] = $derived((share > 0 && jumps[way.indexOf(place)]?.(share)) || (tops[place] ?? entry));

  const stateOf = (index: number) => {
    if (!ball) return index <= behind ? "done" : "later";
    if (index === place && place === here) return "now";
    return index <= place ? "done" : "later";
  };

  /** Moves the steps. A wheel goes up and down, and the page may need it. */
  function onwheel(event: WheelEvent): void {
    const across = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    if (event.ctrlKey || (!across && document.documentElement.scrollHeight > innerHeight)) return;
    pan = moved - shift + (across ? event.deltaX : event.deltaY);
  }

  /** Where the finger was. */
  let finger = 0;

  function onpointermove({ pointerType, clientX }: PointerEvent): void {
    if (pointerType === "touch") pan = moved - shift + finger - clientX;
    finger = clientX;
  }

  /** A step that has the focus comes into the window. */
  function onfocusin({ target }: FocusEvent): void {
    const index = [...(list?.children ?? [])].findIndex((one) => one.contains(target as Node));
    const held = steps[index];
    if (!held || !stage) return;
    const left = held.x - LEAN * held.height - stage.margin;
    const least = Math.min(left, held.x + held.width - stage.width);
    pan = Math.max(least, Math.min(left, moved)) - shift;
  }

  onMount(() => {
    if (place === here) return;
    let stop: (() => void) | undefined;
    const { length } = jumps;
    const beat = length > 1 ? 400 : 620;
    const waiting = setTimeout(() => {
      // To the end of the trail in any case: on a slow network it comes when the jump has begun.
      stop = play(beat * (length + 1), (done) => {
        clock = (length + 1) * done;
        place = way[Math.min(length, Math.floor(clock))] ?? here;
      });
    }, 320);
    return () => {
      clearTimeout(waiting);
      stop?.();
    };
  });
</script>

<div class="stairs" role="presentation" {onwheel} onpointerdown={({ clientX }) => (finger = clientX)} {onpointermove} {onfocusin} {@attach staged((room) => (stage = room))}>
  {#if stage}
    <div class="strip" style:transform="translateX({-moved}px)" style:--narrow="{Math.min(...steps.map(({ width }) => width))}px" style:--wide="{goal?.width ?? 0}px" style:--tall="{goal?.height ?? 0}px">
      <svg class="jumps" aria-hidden="true">
        {#each tops as top, index (index)}
          {#if index !== aside && (index > 0 || behindFirst)}
            {@const before = index === aside + 1 ? index - 2 : index - 1}
            {@const later = stateOf(index) === "later"}
            <path class:later d={(later && index !== here ? trace : draw)(tops[before] ?? entry, top, rise, 1)} />
          {/if}
        {/each}
        {#if share > 0}<path d={draw(tops[place] ?? entry, tops[next] ?? entry, rise, share)} />{/if}
      </svg>
      {#if Show && clock > 0}<Show {trail} {jumps} now={clock} d={stage.d} />{/if}
      <ol bind:this={list}>
        {#each steps as { x: left, width, height }, index (index)}
          {@const state = stateOf(index)}
          <li
            class="step {state}"
            aria-current={state === "now" ? "step" : undefined}
            style:left="{left}px"
            style:width="{width}px"
            style:height="{height}px">{@render step(index, state, Math.min(width, stage.width - left + LEAN * height + moved))}</li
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
    /* Without it Safari measures them before they are stretched, and leaves them flat. */
    height: 100%;
    min-width: 0;
    min-height: 0;
    touch-action: pan-y;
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

  @media (prefers-reduced-motion: reduce) {
    .step {
      transition: none;
    }
  }
</style>
