<script lang="ts">
  import { onMount } from "svelte";
  import { AGAIN, type Test, type Usual } from "../../learn/free";
  import Ball from "../../look/Ball.svelte";
  import { toTitle } from "../../look/focus";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import { staged } from "../../look/stage";
  import { calm, HOP, LEAN, play, type Point, SEEN, type Stage } from "../../look/stairs";
  import TextButton from "../../look/TextButton.svelte";
  import { flight } from "../../look/trail.svelte";
  import Upright from "../../look/Upright.svelte";
  import { nameOf } from "./say";
  import { figureOf, speedOf } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app, type Outcome } from "../../state/app.svelte";
  import { soundEnd, soundOver } from "../../state/sounds";

  interface Props {
    outcome: Outcome;
    test: Test;
    /** The tests of this kind before this one. */
    usual: Usual;
    /** The letters that went wrong, the worst first. */
    wrong: readonly { readonly letter: string; readonly times: number }[];
    /** Another text of the same kind, or this one once more. */
    onagain: (same: boolean) => void;
    onchallenge?: (() => void) | undefined;
    onleave: () => void;
  }

  const { outcome, test, usual, wrong, onagain, onchallenge, onleave }: Props = $props();
  const { score, place } = $derived(outcome.run);

  const { unit } = app.settings;
  const shown = (speed: number) => figureOf(speed, unit);
  const speed = $derived(shown(speedOf(score)));

  const compared = $derived.by(() => {
    if (place.endsWith(AGAIN)) return m.free_end_same();
    if (test.covered) return m.free_end_covered({ usual: shown(outcome.usual) });
    if (usual.speed === undefined) return m.free_end_missing({ count: usual.missing });
    return m.free_end_usual({ usual: shown(usual.speed) });
  });
  const MOST = 3;
  const letters = $derived(
    wrong
      .slice(0, MOST)
      .map(({ letter, times }) =>
        m.free_end_letter({
          letter: letter === " " ? m.free_space() : m.free_quoted({ letter }),
          count: times,
        }),
      )
      .join(", "),
  );

  let stage = $state.raw<Stage>();
  /** Jumps done: 1.5 is half way from this test to what comes next. */
  let clock = $state(0);
  const d = $derived(stage?.d ?? 1);
  const small = $derived((stage?.width ?? 1440) < 860);

  /** The latest tests are steps as high as they were fast, and the last one is this. */
  const layout = $derived.by(() => {
    if (!stage) return undefined;
    const { width, margin } = stage;
    const tall = small ? 232 : Math.max(190, 250 * d);
    const wide = Math.min(Math.max(370, 470 * d), width - 1.5 * margin - LEAN * tall);
    const goal = small ? margin + LEAN * tall : width - 0.6 * margin - wide;
    const latest = [...usual.runs.map((run) => speedOf(run.score)), speedOf(score)].slice(
      small ? -3 : -6,
    );
    const most = Math.max(...latest);
    const highest = small ? 180 : 330 * d;
    const start = margin + LEAN * highest;
    const column = Math.min(150 * d, ((small ? width : goal) - start) / latest.length);
    // The last one stands beside what comes next, however few they are.
    const first = small ? start : goal - column * latest.length;
    const steps = latest.map((value, index) => {
      const height = Math.max(64 * d, (highest * value) / most);
      const x = first + index * column;
      return { x, width: column - 6, height, speed: shown(value), top: [x - LEAN * height + column / 2, -height] as Point };
    });
    return { wide, tall, goal, steps };
  });
  const rise = $derived(96 * d);
  const points = $derived.by((): Point[] => {
    if (!layout || !stage) return [];
    const { steps, goal, tall, wide } = layout;
    const mine = steps.at(-1)?.top ?? [0, 0];
    const before = steps.at(-2)?.top ?? [-110 * d, mine[1]];
    return small ? [before, mine] : [before, mine, [goal - LEAN * tall + wide / 2, -tall]];
  });
  const jump = $derived(Math.min(Math.floor(clock), points.length - 2));
  const { during, trace, trail, Show } = $derived(flight());
  const jumps = $derived(
    points.slice(1).map((to, index) => (share: number) => during(points[index] ?? to, to, rise, share)),
  );
  const [x, y] = $derived(jumps[jump]?.(Math.min(1, clock - jump)) ?? [0, 0]);
  const landed = $derived(clock >= points.length - 1);

  onMount(() => {
    toTitle();
    let stop: (() => void) | undefined;
    const waiting = setTimeout(() => {
      const last = points.length - 1;
      void soundEnd({ stars: 1, wait: calm() ? 0 : HOP });
      // One more than the last jump: the trail goes away.
      stop = play(HOP * (last + 1), (share) => (clock = share * (last + 1)));
    }, SEEN);
    return () => {
      clearTimeout(waiting);
      stop?.();
      soundOver();
    };
  });
</script>

<main class="battuta sun end" class:small>
  <div class="told">
    <h1>{(unit === "words" ? m.free_end_words : m.free_end_letters)({ count: speed })}</h1>
    <p>{compared}</p>
    <p>
      {m.free_end_right({ right: score.right, typed: score.typed })}
      {#if wrong.length > 0}{m.free_end_wrong({ letters, more: wrong.length > MOST ? "yes" : "no" })}{/if}
    </p>
    <p class="links">
      <TextButton label={m.free_end_again()} onpress={() => onagain(true)} />
      {#if onchallenge}<TextButton label={m.free_end_challenge()} onpress={onchallenge} />{/if}
      <TextButton label={m.free_back()} onpress={onleave} />
    </p>
  </div>
  <div class="room" {@attach staged((room) => (stage = room))}>
    {#if layout}
      <!-- In a narrow window what comes next lies under the steps. -->
      <div class="steps" style:bottom={small ? `${layout.tall + 24}px` : undefined}>
      <svg class="jumps" aria-hidden="true">
        {#each points.slice(1) as to, index (index)}
          {#if index <= jump}<path d={trace(points[index] ?? to, to, rise, Math.min(1, clock - index))} />{/if}
        {/each}
      </svg>
      {#if Show && clock > 0}<Show {trail} {jumps} now={clock} {d} />{/if}
      <ol aria-label={m.free_end_latest()}>
        {#each layout.steps as { x: left, width, height, speed: value }, index (index)}
          {@const mine = index === layout.steps.length - 1}
          <li
            class:mine={mine && clock >= 1}
            class:waiting={mine && clock < 1}
            style:left="{left}px"
            style:width="{width}px"
            style:height="{height}px"
            style:--digits={String(value).length}
            style:--wide="{width}px"
          >
            <Upright text={String(value)} />
          </li>
        {/each}
      </ol>
      <Ball {x} {y} points={outcome.points} grown={landed} unit={m.free_points({ count: outcome.points })} />
      </div>
      <div class="goal" style:left="{layout.goal}px" style:width="{(stage?.width ?? 0) - layout.goal + LEAN * layout.tall + 2}px" style:height="{layout.tall}px">
        <div class="strike" style:width="{layout.wide}px">
          <h2 style:--letters={m.free_end_next().length}><Upright text={m.free_end_next()} /></h2>
          <p>
            <Upright
              text={nameOf(test)}
            />
          </p>
          <SpaceBar deaf={700} label={m.free_go()} onpress={() => onagain(false)} />
        </div>
      </div>
    {/if}
  </div>
</main>

<style>
  .end {
    display: grid;
    grid-template-rows: auto minmax(max(20rem, calc(430 * var(--d))), 1fr);
    min-height: var(--height);
  }

  .told {
    z-index: 1;
    grid-area: 1 / 1 / 2 / 2;
    margin: calc(44 * var(--d)) var(--margin) 0;
  }

  h1 {
    font-size: min(max(2.75rem, calc(104 * var(--d))), 7.4vw);
    white-space: nowrap;
  }

  h1:focus-visible {
    outline: 0;
  }

  .told p {
    max-width: 40em;
    margin-top: calc(12 * var(--d));
    font-size: max(1.125rem, calc(26 * var(--d)));
  }

  .told .links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 2rem;
    margin-top: calc(18 * var(--d));
    font-size: max(1.125rem, calc(22 * var(--d)));
  }

  .room {
    position: relative;
    min-width: 0;
  }

  .jumps {
    position: absolute;
    bottom: 0;
    width: 1px;
    height: 1px;
    overflow: visible;
    fill: none;
    stroke: var(--done);
    stroke-width: calc(8 * var(--d));
  }

  li {
    position: absolute;
    bottom: 0;
    padding: calc(10 * var(--d)) 0 0 calc(20 * var(--d));
    background: var(--done);
    color: var(--on-done);
    /* Letters a minute are longer than words, and six steps are narrow. */
    font-size: min(
      max(1.5rem, calc(44 * var(--d))),
      calc((var(--wide) - 30 * var(--d)) / (0.56 * var(--digits)))
    );
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.1;
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  li.waiting {
    background: var(--later);
    color: var(--ink);
  }

  li.mine {
    background: var(--you);
    color: var(--on-you);
  }

  .goal {
    position: absolute;
    bottom: 0;
    background: var(--strike);
    color: var(--on-strike);
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  .steps {
    position: absolute;
    bottom: 0;
    left: 0;
  }

  .small {
    grid-template-rows: auto minmax(35.5rem, 1fr);
  }

  .small h1 {
    font-size: min(5rem, 13vw);
    white-space: normal;
  }
</style>
