<script lang="ts">
  import Ball from "./Ball.svelte";
  import { staged } from "./stage";
  import { jumping } from "./scene/jump";
  import Pieces from "./scene/Pieces.svelte";
  import { JUMP, LEAN, play, type Point, type Stage } from "./stairs";
  import { trailOf } from "./trails/index";
  import type { Trail } from "./trails/trail";

  interface Props {
    /** Id of the shop, such as `trail.echo`. */
    look: string;
    /** The ball jumps once every time that this grows. Until then a still picture says what it does. */
    turn?: number;
    onend?: () => void;
  }

  const { look, turn = 0, onend }: Props = $props();

  /** The drawing is made of design pixels, and fills its box. */
  const [WIDE, HIGH] = [470, 330];
  const [FROM, TO]: [Point, Point] = [
    [104, -60],
    [350, -112],
  ];

  let trail = $state.raw<Trail>();
  let stage = $state.raw<Stage>();
  /** Jumps done, or nothing while the picture is still. */
  let clock = $state<number>();

  $effect(() => {
    trail = undefined;
    void trailOf(look).then((found) => (trail = found));
  });
  $effect(() => {
    if (turn === 0 || !trail) return;
    return play(2 * JUMP, (share) => {
      clock = share < 1 ? 2 * share : undefined;
      if (share === 1) onend?.();
    });
  });

  const d = $derived(stage ? Math.min(stage.width / WIDE, stage.height / HIGH) : 1);
  const moment = $derived(clock ?? trail?.flying ?? trail?.best ?? 1);
  const { during, trace } = $derived(jumping(trail?.jump));
  const at = $derived((share: number) => during(FROM, TO, 96, share));
  const place = $derived(at(Math.min(1, moment)));
  const line = $derived(trace(FROM, TO, 96, Math.min(1, moment)));
</script>

<!-- A jump between two steps, to see a look that is not worn yet. -->
<div class="show" style:--d="{d}px" {@attach staged((room) => (stage = room))}>
  {#if stage && trail}
    {@const box = `0 ${-HIGH} ${WIDE} ${HIGH}`}
    <svg viewBox={box} style:width="{WIDE * d}px" aria-hidden="true"><path class="line" d={line} /></svg>
    <div class="behind"><Pieces pieces={trail.draw?.(moment, at) ?? []} {d} /></div>
    <svg viewBox={box} style:width="{WIDE * d}px" aria-hidden="true">
      <path class="step" d="M{70 + LEAN * 60} 0L70-60H156L{156 + LEAN * 60} 0zM{294 + LEAN * 112} 0L294-112H408L{408 + LEAN * 112} 0z" />
    </svg>
    <Ball x={place[0] * d} y={place[1] * d} />
  {/if}
</div>

<style>
  .show {
    position: relative;
    overflow: clip;
    width: 100%;
    height: 100%;
  }

  svg {
    position: absolute;
    bottom: 0;
    left: 0;
    overflow: visible;
  }

  /* What falls goes behind the steps. */
  .behind {
    position: absolute;
    bottom: 0;
    left: 0;
    isolation: isolate;
  }

  .step {
    fill: var(--done);
  }

  .line {
    fill: none;
    stroke: var(--done);
    stroke-width: 8;
  }
</style>
