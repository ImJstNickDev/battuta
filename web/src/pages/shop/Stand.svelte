<script lang="ts">
  import { type Snippet, untrack } from "svelte";
  import Ball from "../../look/Ball.svelte";
  import { staged } from "../../look/stage";
  import { endOf, LEAN, play, shiftOf, type Stage } from "../../look/stairs";
  import { flight } from "../../look/trail.svelte";
  import { between, standOf, topOf } from "./stand";

  interface Props {
    count: number;
    /** The white step. When it changes, the ball jumps there. */
    here: number;
    /** Where the ball is at first. */
    from: number;
    /** Beats a minute. */
    tempo: number;
    /** How wide a small step is, in design pixels. */
    slim: number;
    /** Yours, for sale, or out of reach. */
    lookOf: (index: number) => "done" | "later" | "far";
    /** What is written on a step. On the white one, only once the ball is there. */
    step: Snippet<[index: number, now: boolean]>;
    /** What stands on a small step. */
    thing: Snippet<[index: number]>;
    /** What happens where the ball has landed, with a ball of its own. */
    party?: Snippet<[x: number, y: number, d: number]> | undefined;
    onland: () => void;
  }

  const { count, here, from, tempo, slim, lookOf, step, thing, party, onland }: Props = $props();

  let stage = $state.raw<Stage>();
  let list = $state<HTMLElement>();
  /** The step of the ball, until it has landed on the next one. */
  // svelte-ignore state_referenced_locally
  let place = $state(from);
  // svelte-ignore state_referenced_locally
  let start = $state(from);
  /** Up and down on the same step. */
  let again = $state(false);
  /** Jumps done: from 1 to 2 the ball has landed, and its trail goes away. */
  let clock = $state(0);

  const landed = $derived(place === here && !again);
  const share = $derived(landed ? 0 : clock);
  const smooth = $derived(share * share * (3 - 2 * share));
  const steps = $derived.by(() => {
    if (!stage) return [];
    const now = standOf(count, place, stage, slim);
    return share > 0 ? between(now, standOf(count, here, stage, slim), smooth) : now;
  });
  const shift = $derived.by(() => {
    if (!stage) return 0;
    const [now, next] = [shiftOf(steps, place, stage), shiftOf(steps, here, stage)];
    return now + (next - now) * smooth;
  });
  /** How far somebody has moved the steps by hand. The next jump brings them back. */
  let pan = $state(0);
  const most = $derived.by(() => {
    const [last, room] = [steps.at(-1), stage];
    return last && room ? Math.max(shift, endOf(last, room)) : 0;
  });
  const moved = $derived(Math.max(0, Math.min(most, shift + pan * (1 - smooth))));

  const tops = $derived(steps.map(topOf));
  const { during, trace, trail, Show } = $derived(flight());
  const rise = $derived(96 * (stage?.d ?? 1));
  const spot = (index: number) => tops[index] ?? ([0, 0] as const);
  const jumped = $derived((done: number) => during(spot(start), spot(here), rise, done));
  const [x, y] = $derived(share > 0 ? jumped(share) : spot(place));

  let stop = () => {};

  function jump(): void {
    stop();
    start = place;
    // To the end of the trail in any case: on a slow network it comes when the jump has begun.
    stop = play(1240, (done) => {
      clock = 2 * done;
      if (clock < 1 || landed) return;
      place = here;
      again = false;
      pan = 0;
      onland();
    });
  }

  /** Jumps once more, where it stands. */
  export function repeat(): void {
    if (!landed) return;
    clock = 0;
    again = true;
    jump();
  }

  // A page is seen before something moves in it.
  let wait = 320;
  $effect(() => {
    const to = here;
    if (untrack(() => place) === to) return;
    clock = 0;
    const waiting = setTimeout(jump, wait);
    wait = 0;
    return () => {
      clearTimeout(waiting);
      stop();
      // Whoever is in a hurry finds the ball where it was going.
      place = to;
      again = false;
    };
  });

  /** A wheel goes up and down, and the page may need it. */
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

  /** A step that the keyboard reaches comes into the window. Under a finger it has to stay where it
   * is, or the click would land beside it. */
  function onfocusin({ target }: FocusEvent): void {
    if (!(target instanceof Element && target.matches(":focus-visible"))) return;
    const index = [...(list?.children ?? [])].findIndex((one) => one.contains(target));
    const held = steps[index];
    if (!held || !stage) return;
    const left = held.x - LEAN * held.height - stage.margin;
    const least = Math.min(left, held.x + held.width - stage.width);
    pan = Math.max(least, Math.min(left, moved)) - shift;
  }
</script>

<!-- As the steps of the path, with a thing on each. The ball takes the place of the one that it
     tries, and the jump is the one that is worn. -->
<div class="stand" role="presentation" {onwheel} onpointerdown={({ clientX }) => (finger = clientX)} {onpointermove} {onfocusin} {@attach staged((room) => (stage = room))}>
  {#if stage}
    <div class="strip" style:transform="translateX({-moved}px)">
      {#if share > 0 && place !== here}<svg aria-hidden="true"><path d={trace(spot(place), spot(here), rise, share)} /></svg>{/if}
      {#if Show && clock > 0}<Show {trail} jumps={[jumped]} now={clock} d={stage.d} />{/if}
      {#if landed}{@render party?.(x, y, stage.d)}{/if}
      <ol bind:this={list}>
        {#each steps as { x: left, width, height }, index (index)}
          {@const now = index === here && index === place}
          <li
            class={now ? "now" : lookOf(index)}
            aria-current={now ? "true" : undefined}
            style:left="{left}px"
            style:width="{width}px"
            style:height="{height}px">{@render step(index, now)}</li
          >
        {/each}
      </ol>
      {#each tops as [left, top], index (index)}
        {#if index !== place || place !== here}
          <div class="thing" style:transform="translate({left}px, {top}px)">{@render thing(index)}</div>
        {/if}
      {/each}
      {#if !party || !landed}<Ball {x} {y} tempo={landed ? tempo : 0} />{/if}
    </div>
  {/if}
</div>

<style>
  .stand {
    position: relative;
    min-width: 0;
    min-height: 0;
    touch-action: pan-y;
  }

  /* Sentences take more lines there, and the page scrolls. */
  @media (max-width: 374px) {
    .stand {
      min-height: 32rem;
    }
  }

  .strip {
    position: absolute;
    inset: auto 0 0;
    height: 0;
  }

  svg {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: visible;
    fill: none;
    stroke: var(--done);
    stroke-width: calc(8 * var(--d));
  }

  .thing {
    position: absolute;
    bottom: 0;
    left: 0;
    display: grid;
    justify-content: center;
    width: 0;
    pointer-events: none;
  }

  /* Everything inside leans too: what is written has to stand up again. */
  li {
    position: absolute;
    bottom: 0;
    background: var(--later);
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  .far {
    background: color-mix(in oklab, var(--later), var(--ground) 50%);
  }

  .done {
    background: var(--done);
    color: var(--on-done);
  }

  .now {
    z-index: 1;
    background: var(--strike);
    color: var(--on-strike);
  }
</style>
