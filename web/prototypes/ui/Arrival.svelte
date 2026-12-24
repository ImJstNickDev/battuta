<script lang="ts">
  import { onMount } from "svelte";
  import { type Arrival, GOAL, PRECISE } from "../data/progress.svelte";
  import { nextStanding, speedOf, standingName } from "../data/ranks";
  import Ball from "./Ball.svelte";
  import HighFive from "./HighFive.svelte";
  import Level from "./Level.svelte";
  import SpaceBar from "./SpaceBar.svelte";
  import { staged } from "./stage";
  import { during, LEAN, play, type Point, type Stage, trace } from "./stairs";
  import Upright from "./Upright.svelte";
  import "./theme.css";

  interface Props {
    arrival: Arrival;
    /** Colour of the unit where the path goes on. */
    ground: string;
    onclose: () => void;
    onagain: () => void;
  }

  const { arrival, ground, onclose, onagain }: Props = $props();
  const { score, marks, before, after, days, opened, promoted, missed, next, stop } = $derived(arrival);

  /** Letters stop shrinking before the drawings do, and the white step has to hold its button. */
  const [WIDE, WIDEST] = [370, 470];
  /** How far down its box a star has its feet. */
  const FEET = 0.92;

  /** All of them: the ball ends in a hand. */
  const five = $derived(!missed && marks.every(({ won }) => won));

  const title = $derived.by(() => {
    if (missed) return "Ci sei quasi";
    if (promoted) return `${standingName(promoted)}!`;
    if (stop.kind === "challenge") return "Sfida vinta!";
    return five ? "Batti cinque!" : "Tappa finita!";
  });
  const week = $derived.by(() => {
    if (days === undefined || days > GOAL) return "";
    if (days === GOAL) return `E la settimana è completa: ${GOAL} giorni su ${GOAL}.`;
    return days === 1 ? `È il primo giorno su ${GOAL} di questa settimana.` : `E sono ${days} giorni su ${GOAL} questa settimana.`;
  });
  const lead = $derived.by(() => {
    if (opened) return `${opened.gain} Adesso tocca a ${opened.next}.`;
    if (missed && stop.kind === "exam") return "Non perdi niente: riprova quando vuoi.";
    if (missed) return `Per passare servono ${PRECISE} lettere giuste ogni 100. Riprova con calma.`;
    const higher = promoted && nextStanding(promoted);
    if (higher) return `È il tuo grado, adesso. Per ${standingName(higher)} servono ${speedOf(higher)} parole al minuto.`;
    if (promoted) return "È il grado più alto che c’è.";
    if (before.number + before.share === 0) return "Ogni lettera giusta vale un punto.";
    return `${stop.kind === "rain" ? "Ha smesso di piovere" : `Hai finito ${stop.called}`}. ${week}`;
  });

  let stage = $state.raw<Stage>();
  /** Jumps done, as a number that grows: 1.5 is half way from the first step to the next. */
  let clock = $state(0);

  /** No room for jumps: the steps lie one under the other. */
  const small = $derived((stage?.width ?? 1440) < 860);
  const d = $derived(stage?.d ?? 1);
  const rise = $derived(96 * d);
  /** A step for each thing that was asked, with its star on top, up to the white one: what comes next. */
  const layout = $derived.by(() => {
    if (!stage || small) return undefined;
    const { width, margin } = stage;
    const wide = Math.max(WIDE, WIDEST * d);
    const tall = Math.max(160, 250 * d);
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
    const end: Point = [goal - LEAN * tall + wide / 2, five ? -tall - 30 * d : -tall];
    return [[-110 * d, -tall], ...tops.filter((_, index) => marks[index]?.won), end];
  });
  const jump = $derived(Math.min(Math.floor(clock), landings.length - 2));
  const [x, y] = $derived.by((): Point => {
    const [from, to] = [landings[jump], landings[jump + 1]];
    return from && to ? during(from, to, rise, clock - jump) : [0, 0];
  });
  const landed = $derived(clock >= landings.length - 1);
  /** A star is won when the ball touches it. */
  const reached = (index: number) =>
    small || clock >= marks.slice(0, index + 1).filter(({ won }) => won).length;

  onMount(() => {
    let halt: (() => void) | undefined;
    const waiting = setTimeout(() => {
      const last = landings.length - 1;
      halt = play(360 * last, (share) => (clock = share * last));
    }, 200);
    return () => {
      clearTimeout(waiting);
      halt?.();
    };
  });

  const focused = (heading: HTMLElement) => heading.focus({ preventScroll: true });
</script>

<main class="battuta arrival {missed ? ground : 'sun'}" class:landed>
  <div class="told">
    <h1 tabindex="-1" {@attach focused}>{title}</h1>
    <p>{lead}</p>
    <p class="points" class:unseen={!small}>+{score.points} punti</p>
    {#if missed}<button type="button" onclick={onclose}>{stop.kind === "exam" ? "Torna alla velocità" : "Torna al percorso"}</button>{/if}
  </div>

  <div class="room" class:small {@attach staged((room) => (stage = room))}>
    {#if stage}
      {#if five && layout}
        <div class="hand" style:left="{landings.at(-1)?.[0]}px" style:bottom="{layout.tall - 63 * d}px"><HighFive /></div>
      {/if}
      <svg class="jumps" aria-hidden="true">
        {#each landings.slice(1) as to, index (index)}
          {#if index < jump}<path d={trace(landings[index] ?? to, to, rise)} />
          {:else if index === jump}<path d={trace(landings[index] ?? to, to, rise, clock - jump)} />{/if}
        {/each}
      </svg>
      <ul>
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
              <h2><Upright text={name} /><span class="unseen">, stella {won ? "presa" : "mancata"}</span></h2>
              <p><Upright text={detail} /></p>
            </div>
          </li>
        {/each}
      </ul>
      <div
        class="goal"
        style:left={layout && `${layout.goal}px`}
        style:width={layout && `${Math.max(layout.wide, stage.width - layout.goal + LEAN * layout.tall + 2)}px`}
        style:height={layout && `${layout.tall}px`}
      >
        <div class="strike" style:width={layout && `${layout.wide}px`}>
          <h2 style:--letters={next.name.length}><Upright text={next.name} /></h2>
          <p><Upright text={next.detail} /></p>
          <SpaceBar
            deaf={700}
            label={missed ? "Premi spazio per riprovare" : "Premi spazio per continuare"}
            onpress={missed ? onagain : onclose}
          />
        </div>
      </div>
      {#if layout}<Ball {x} y={y + 5 * d} points={score.points} grown={landed} />{/if}
    {/if}
  </div>

  <Level {before} {after} />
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
    font-size: min(max(3.5rem, calc(124 * var(--d))), 8.3vw);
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
    color: var(--you);
    font-size: 2.25rem;
    font-weight: 800;
    letter-spacing: -0.02em;
  }

  .told button {
    margin-top: calc(14 * var(--d));
    text-decoration: underline 1px;
    text-underline-offset: 0.25em;
  }

  .told button:hover {
    text-decoration-thickness: 2px;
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
    transition: background-color 120ms;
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
      font-size: min(5rem, 14vw);
    }

    .room {
      padding: 1.5rem var(--margin) 0;
    }

    /* One line for each, as wide as what comes next. */
    li {
      display: flex;
      gap: 1.25rem;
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
  }

  /* The button takes two lines. */
  @media (max-width: 480px) {
    .goal {
      height: 14.5rem;
      margin-left: 6rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    li.done i {
      animation: none;
    }

    .step,
    .hand {
      transition: none;
    }
  }
</style>
