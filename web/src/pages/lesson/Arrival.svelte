<script lang="ts">
  import { onMount } from "svelte";
  import { inFigures } from "../../app/numbers";
  import { isWeekly } from "../../game/hard";
  import Ball from "../../look/Ball.svelte";
  import Disc from "../../look/Disc.svelte";
  import { toTitle } from "../../look/focus";
  import HighFive from "../../look/HighFive.svelte";
  import type PartyKind from "../../look/Party.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import { staged } from "../../look/stage";
  import { calm, HOP, LEAN, play, type Point, SEEN, type Stage } from "../../look/stairs";
  import TextButton from "../../look/TextButton.svelte";
  import { flight } from "../../look/trail.svelte";
  import Upright from "../../look/Upright.svelte";
  import { worn } from "../../look/worn.svelte";
  import { m } from "../../paraglide/messages";
  import { app, type Outcome } from "../../state/app.svelte";
  import { soundEnd, soundOver } from "../../state/sounds";
  import { widestOfTwo } from "../path/items";
  import type { Advice } from "./advice";
  import Level from "./Level.svelte";
  import { isFree, nextOf } from "./next";
  import { prepare } from "./prepare";
  import type { Task } from "./task";
  import { leadOf, marksFor, type Reach, titleOf } from "./told";

  interface Props {
    task: Task;
    outcome: Outcome;
    advice: Advice | undefined;
    reach: Reach | undefined;
    /** To what comes next, or to the same text when it has to be tried again. */
    onnext: () => void;
    /** To something else, instead. */
    onjump: (place: string) => void;
    onhome: () => void;
  }

  const { task, outcome, advice, reach, onnext, onjump, onhome }: Props = $props();
  const { before, after, points } = $derived(outcome);
  const missed = $derived(outcome.passed === false);
  const next = $derived(nextOf(task, outcome));
  const marks = $derived(marksFor(task, outcome, app.settings.unit));

  /** Letters stop shrinking before the drawings do, and the white step has to hold its button. */
  const [WIDE, WIDEST] = [370, 470];
  /** How far down its box a star has its feet. */
  const FEET = 0.92;

  /** All of them: the ball ends in a hand. */
  const five = $derived(!missed && marks.every(({ won }) => won));
  /** What takes the place of the hand, for whoever wears a celebration. */
  const party = $derived(five && worn.party !== "plain");
  let Party = $state.raw<typeof PartyKind>();
  $effect(() => {
    // Without a network the ball stands there with its points, and nothing is missing.
    if (party) void import("../../look/Party.svelte").then((part) => (Party = part.default)).catch(() => {});
  });
  const title = $derived(titleOf(task, outcome, five, party));
  const lead = $derived(leadOf(task, outcome, advice, next, reach));

  let stage = $state.raw<Stage>();
  /** Jumps done, as a number that grows: 1.5 is half way from the first step to the next. */
  let clock = $state(0);

  /** No room for jumps: the steps lie one under the other, and the ball hops beside its points. */
  const small = $derived((stage?.width ?? 1440) < 860);
  const d = $derived(stage?.d ?? 1);
  const rise = $derived(96 * d);
  /** A name on two lines, and a line below them, need more room above the button. */
  const taller = $derived(next.name.length > 14 && next.detail !== "");
  /** A step for each thing that was asked, with its star on top, up to the white one: what comes next. */
  const layout = $derived.by(() => {
    if (!stage || small) return undefined;
    const { width, margin } = stage;
    const wide = Math.max(WIDE, WIDEST * d);
    const tall = taller ? Math.max(190, 280 * d) : Math.max(160, 250 * d);
    const goal = width - 0.6 * margin - wide;
    const star = 128 * d;
    const heights = marks.map((_, index) => Math.max(104, 112 * d) + index * 30 * d);
    const start = margin + LEAN * (heights[0] ?? 0);
    const column = (goal - start) / marks.length;
    const steps = heights.map((height, index) => {
      const [x, wideness] = [start + index * column, column - 6];
      return { x, width: wideness, height, middle: x - LEAN * height + wideness / 2 };
    });
    return { wide, tall, goal, star, steps };
  });

  /** The ball touches the stars that were won, flies over the others, and ends in the hand. */
  const landings = $derived.by((): Point[] => {
    if (!layout) return [];
    const { wide, tall, goal, star, steps } = layout;
    const tops = steps.map(({ middle, height }): Point => [middle, -height - FEET * star]);
    // The hand stands further right, or the longest title would run into its thumb.
    const middle = (five && !party ? 0.62 : 0.5) * wide;
    const end: Point = [goal - LEAN * tall + middle, -tall - (party ? 5 : five ? 30 : 0) * d];
    return [[-110 * d, -tall], ...tops.filter((_, index) => marks[index]?.won), end];
  });
  const jump = $derived(Math.min(Math.floor(clock), landings.length - 2));
  const { during, trace, trail, Show } = $derived(flight());
  /** Where the ball is after a share of each jump. */
  const jumps = $derived(
    landings.slice(1).map((to, index) => (share: number) => during(landings[index] ?? to, to, rise, share)),
  );
  const share = $derived(Math.min(1, clock - jump));
  const [x, y] = $derived(jumps[jump]?.(share) ?? [0, 0]);
  const stars = $derived(marks.filter(({ won }) => won).length);
  /** One jump for each star, and the one into the hand. A narrow window has the same times. */
  const last = $derived(stars + 1);
  const landed = $derived(clock >= last);
  /** The points have filled the level, one jump later. */
  const filled = $derived(clock >= last + 1);
  /** A star is won when the ball touches it. */
  const reached = (index: number) =>
    clock >= marks.slice(0, index + 1).filter(({ won }) => won).length;

  onMount(() => {
    let halt: (() => void) | undefined;
    // Without a star the first jump is the last one, and a new level comes after it.
    const wait = calm() ? 0 : HOP * (stars > 0 ? 1 : 2);
    const waiting = setTimeout(() => {
      // Together with the ball: a page that opens late must not leave it behind.
      void soundEnd({ stars, level: after.number > before.number, wait });
      // One more than the last jump: the trail goes away.
      halt = play(HOP * (last + 1), (done) => (clock = done * (last + 1)));
    }, SEEN);
    return () => {
      clearTimeout(waiting);
      halt?.();
      soundOver();
    };
  });

  $effect(toTitle);
  $effect(() => (filled ? prepare(next.place) : undefined));
</script>

<svelte:head><title>{title} - Battuta</title></svelte:head>

<main class="battuta arrival {missed ? task.ground : 'sun'}" class:landed>
  <div class="told">
    <!-- Who listens hears all of it at once, down to what the space bar does. -->
    <h1 aria-describedby="lead points marks next" style:--letters={title.length}>{title}</h1>
    {#if lead}<p id="lead">{lead}</p>{/if}
    {#if points > 0}<p id="points" class="points" class:unseen={!small}>{#if small}<i style:--hops={stars} style:--hop="{HOP}ms" style:--seen="{SEEN}ms"><Disc look={worn.ball} /></i>{/if}+{m.lesson_points({ count: points, points: inFigures(points) })}</p>{/if}
    {#if next.jump}{@const { label, place } = next.jump}<TextButton {label} onpress={() => onjump(place)} />
    {:else if next.place}
      <TextButton
        label={isWeekly(task.place) ? m.rivals_back() : isFree(task.place) ? m.lesson_to_free() : m.lesson_to_path()}
        onpress={onhome}
      />
    {/if}
  </div>

  <div class="room" class:small {@attach staged((room) => (stage = room))}>
    {#if stage}
      {#if five && layout && !party}
        <div class="hand" style:left="{landings.at(-1)?.[0]}px" style:bottom="{layout.tall - 63 * d}px"><HighFive /></div>
      {/if}
      <svg class="jumps" aria-hidden="true">
        {#each landings.slice(1) as to, index (index)}
          {#if index < jump}<path d={trace(landings[index] ?? to, to, rise, 1)} />
          {:else if index === jump}<path d={trace(landings[index] ?? to, to, rise, share)} />{/if}
        {/each}
      </svg>
      {#if Show && layout}<Show {trail} {jumps} now={clock} {d} />{/if}
      {#if Party && layout}
        <Party {x} y={y + 5 * d} {d} begun={landed} {points} unit={m.lesson_points_unit({ count: points })} line={task.lines.at(-1) ?? ""} />
      {/if}
      <ul id="marks">
        {#each marks as { name, won, detail }, index (name)}
          {@const step = layout?.steps[index]}
          {@const done = won && reached(index)}
          <li class:done>
            <i
              style:left={layout && step && `${step.middle - layout.star / 2}px`}
              style:bottom={layout && step && `${step.height - (1 - FEET) * layout.star}px`}
              style:--size={layout && `${layout.star}px`}
            ></i>
            <div
              class="step"
              style:left={step && `${step.x}px`}
              style:width={step && `${step.width}px`}
              style:height={step && `${step.height}px`}
            >
              <h2><Upright text={name} /><span class="unseen">{m.lesson_star({ won: won ? "yes" : "no" })}</span></h2>
              {#if detail}<p><Upright text={detail} /></p>{/if}
            </div>
          </li>
        {/each}
      </ul>
      <div
        class="goal"
        class:taller
        style:left={layout && `${layout.goal}px`}
        style:width={layout && `${Math.max(layout.wide, stage.width - layout.goal + LEAN * layout.tall + 2)}px`}
        style:height={layout && `${layout.tall}px`}
      >
        <div id="next" class="strike" style:width={layout && `${layout.wide}px`}>
          <h2 style:--letters={Math.max(next.name.length > 14 ? 13 : 0, widestOfTwo(next.name))}><Upright text={next.name} /></h2>
          <p><Upright text={next.detail} /></p>
          <SpaceBar
            deaf={700}
            label={next.again ? m.lesson_retry() : m.lesson_continue()}
            onpress={onnext}
          />
        </div>
      </div>
      {#if layout && !(Party && landed)}<Ball {x} y={y + 5 * d} {points} unit={m.lesson_points_unit({ count: points })} grown={landed} />{/if}
    {/if}
  </div>

  {#if app.settings.level}<Level {before} {after} {landed} {filled} />{/if}
</main>

<style>
  .arrival {
    display: grid;
    grid-template-rows: auto minmax(28rem, 1fr) auto;
    min-height: var(--height);
  }

  .told {
    z-index: 1;
    grid-area: 1 / 1 / 3 / 2;
    align-self: start;
    width: fit-content;
    max-width: min(calc(800 * var(--d)), 50vw);
    margin: calc(44 * var(--d)) var(--margin) 0;
  }

  h1 {
    /* Half of the window, however long it is: then the hand begins, or the celebration. */
    font-size: min(max(3.5rem, calc(116 * var(--d))), calc(50vw / ((0.46 + var(--spaced)) * var(--letters))));
    letter-spacing: -0.025em;
    white-space: nowrap;
  }

  h1:focus-visible {
    outline: 0;
  }

  .told p {
    max-width: 36em;
    margin-top: calc(14 * var(--d));
    font-size: max(1.125rem, calc(26 * var(--d)));
  }

  .told .points {
    /* The ball hops, and what is above stays in sight. */
    margin-top: 1.5rem;
    color: var(--you);
    font-size: 2.25rem;
    font-weight: 800;
    letter-spacing: -0.02em;
  }

  .points i {
    display: inline-block;
    width: 3.5rem;
    height: 3.5rem;
    margin-right: 0.75rem;
    vertical-align: middle;
    animation: hop var(--hop) var(--seen) var(--hops);
  }

  @keyframes hop {
    from,
    to {
      transform: scale(1.08, 0.9);
      animation-timing-function: cubic-bezier(0.2, 0.6, 0.4, 1);
    }

    50% {
      transform: translateY(-36%);
      animation-timing-function: cubic-bezier(0.6, 0, 0.8, 0.4);
    }
  }

  .told :global(.link) {
    margin-top: calc(14 * var(--d));
    font-size: max(1.125rem, calc(22 * var(--d)));
  }

  .room {
    position: relative;
    grid-area: 1 / 1 / 3 / 2;
    overflow: clip;
    min-width: 0;
  }

  .hand {
    --tall: calc(500 * var(--d));

    position: absolute;
    transform: translate(-50%, 105%);
    transition: transform 260ms cubic-bezier(0.2, 0.7, 0.3, 1);
  }

  .landed .hand {
    transform: translate(-50%, 0);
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

  li i {
    position: absolute;
    width: var(--size);
    height: var(--size);
    background: var(--later);
    transform-origin: 50% 92%;
    clip-path: polygon(50% 0, 64.5% 31%, 98% 35%, 73% 58.5%, 79.5% 92%, 50% 75%, 20.5% 92%, 27% 58.5%, 2% 35%, 35.5% 31%);
  }

  /* Just won, like the points. */
  li.done i {
    background: var(--you);
    animation: win 320ms cubic-bezier(0.3, 0, 0.4, 1);
  }

  @keyframes win {
    from {
      transform: scale(1.15, 0.72);
    }

    55% {
      transform: scale(0.94, 1.12);
    }
  }

  /* Pale until the ball strikes, then ink, as on the path. */
  .step {
    position: absolute;
    bottom: 0;
    padding: calc(12 * var(--d)) calc(8 * var(--d)) 0 calc(18 * var(--d));
    background: var(--later);
    font-size: max(1rem, calc(21 * var(--d)));
    line-height: 1.25;
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
    /* The words change half way, or for a moment they would have the colour of their step. */
    transition:
      background-color 120ms,
      color 0s 40ms;
  }

  .done .step {
    background: var(--done);
    color: var(--on-done);
  }

  li h2 {
    font-size: max(1.25rem, calc(32 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.2;
  }

  li p {
    margin-top: calc(4 * var(--d));
  }

  /* A long name takes two lines: as large as thirteen letters allow, or it would touch the space bar. */
  .arrival .goal h2 {
    text-wrap: balance;
    white-space: normal;
  }

  .goal {
    position: absolute;
    bottom: 0;
    background: var(--strike);
    color: var(--on-strike);
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  @media (max-width: 859.98px) {
    .arrival {
      grid-template-rows: auto;
      align-content: start;
    }

    .told,
    .room {
      grid-area: auto;
    }

    .told {
      max-width: none;
    }

    h1 {
      font-size: min(5rem, 12.5vw);
    }

    .room {
      padding: 1.5rem var(--margin) 0;
    }

    /* One line for each, as wide as what comes next. */
    li {
      display: flex;
      /* The top corner of the step leans towards the star. */
      gap: 2rem;
      align-items: center;
      max-width: 35rem;
      margin-bottom: 6px;
    }

    li i {
      --size: 3.5rem;

      position: static;
      flex: none;
    }

    .step {
      position: static;
      flex: 1;
      padding: 0.5rem 1.5rem 0.625rem;
    }

    li p {
      margin: 0;
    }

    /* What leans needs room on its left, for the corner at the top. */
    .goal {
      position: relative;
      max-width: 34rem;
      height: 12rem;
      margin: 1.5rem 0 0 5rem;
    }

    .goal.taller {
      height: 15rem;
    }
  }

  /* The button takes two lines. */
  @media (max-width: 480px) {
    .goal {
      height: 14.5rem;
      margin-left: 6rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    li.done i,
    .points i {
      animation: none;
    }

    .step,
    .hand {
      transition: none;
    }
  }
</style>
