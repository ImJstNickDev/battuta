<script lang="ts">
  import { onMount } from "svelte";
  import { type Arrival, PRECISE, type Progress } from "../data/progress.svelte";
  import { nextStanding, speedOf, standingName } from "../data/ranks";
  import Ball from "./Ball.svelte";
  import HighFive from "./HighFive.svelte";
  import SpaceBar from "./SpaceBar.svelte";
  import { staged } from "./stage";
  import { during, LEAN, play, type Point, type Stage, topOf, trace } from "./stairs";
  import Status from "./Status.svelte";
  import Upright from "./Upright.svelte";
  import "./theme.css";

  interface Props {
    arrival: Arrival;
    progress: Progress;
    /** Colour of the unit where the path goes on. */
    ground: string;
    onclose: () => void;
    onagain: () => void;
  }

  /** Letters stop shrinking before the drawings do, and the white step has to hold its button. */
  const [WIDE, WIDEST] = [370, 470];

  const { arrival, progress, ground, onclose, onagain }: Props = $props();
  const { score, marks, before, after, opened, promoted, missed, next, stop } = $derived(arrival);

  /** All the marks: the ball ends in a hand. */
  const five = $derived(!missed && marks.every(({ won }) => won));

  const title = $derived.by(() => {
    if (missed) return "Ci sei quasi";
    if (promoted) return `${standingName(promoted)}!`;
    if (stop.kind === "challenge") return "Sfida vinta!";
    return five ? "Batti cinque!" : "Tappa finita!";
  });
  const lead = $derived.by(() => {
    if (opened) return `${opened.gain} Adesso tocca a ${opened.next}.`;
    if (missed && stop.kind === "exam") return "Il grado che hai non si perde: riprova quando vuoi.";
    if (missed) return `Per passare servono ${PRECISE} lettere giuste su 100. Riprova con calma.`;
    const higher = promoted && nextStanding(promoted);
    if (higher) return `È il tuo nuovo grado. Per ${standingName(higher)} servono ${speedOf(higher)} parole al minuto.`;
    return `Hai finito ${stop.name}. ${score.advice}`;
  });

  let stage = $state.raw<Stage>();
  /** Jumps done, as a number that grows: 1.5 is half way from the first mark to the next. */
  let clock = $state(0);

  /** No room for jumps: the marks stand one above the other. */
  const small = $derived((stage?.width ?? 1440) < 860);
  const d = $derived(stage?.d ?? 1);
  const rise = $derived(96 * d);
  const layout = $derived.by(() => {
    if (!stage || small) return undefined;
    const wide = Math.max(WIDE, WIDEST * d);
    const [tall, high] = [Math.max(150, 236 * d), Math.max(128, 176 * d)];
    const start = stage.margin + LEAN * high;
    const room = stage.width - start - wide - 40 * d;
    const width = Math.min(340 * d, room / marks.length - 6);
    const steps = marks.map((_, index) => ({ x: start + index * (width + 6), width, height: high }));
    const x = Math.max(start + marks.length * (width + 6) + 28 * d, stage.width - 0.6 * stage.margin - wide);
    return { steps, goal: { x, width: Math.max(wide, stage.width - x + LEAN * tall + 2), height: tall }, wide };
  });

  /** The ball touches the marks that were won, flies over the others, and ends in the hand. */
  const landings = $derived.by((): Point[] => {
    if (!stage || !layout) return [];
    const won = layout.steps.filter((_, index) => marks[index]?.won).map((step) => topOf(step, stage as Stage));
    const [x, y] = topOf({ ...layout.goal, width: layout.wide }, stage);
    const end: Point = five ? [x, y - 70 * d] : [x, y];
    return [[-110 * d, -0.6 * (layout.steps[0]?.height ?? 0)], ...won, end];
  });
  const jump = $derived(Math.min(Math.floor(clock), landings.length - 2));
  const [x, y] = $derived.by((): Point => {
    const [from, to] = [landings[jump], landings[jump + 1]];
    return from && to ? during(from, to, rise, clock - jump) : [0, 0];
  });
  const landed = $derived(clock >= landings.length - 1);
  /** A mark is won when the ball touches it, a missed one when the ball has gone by. */
  const reached = (index: number) => {
    if (small) return true;
    const order = marks.slice(0, index + 1).filter(({ won }) => won).length;
    return clock >= order + (marks[index]?.won ? 0 : 0.5);
  };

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

<main class="battuta arrival {ground}" class:landed>
  <div class="told">
    <h1 tabindex="-1" {@attach focused}>{title}</h1>
    <p>{lead}</p>
    {#if missed}<button type="button" onclick={onclose}>{stop.kind === "exam" ? "Torna ai gradi" : "Torna al percorso"}</button>{/if}
  </div>

  <div class="room" class:small {@attach staged((room) => (stage = room))}>
    {#if stage}
      <svg class="jumps" aria-hidden="true">
        {#each landings.slice(1) as to, index (index)}
          {#if index < jump}<path d={trace(landings[index] ?? to, to, rise)} />
          {:else if index === jump}<path d={trace(landings[index] ?? to, to, rise, clock - jump)} />{/if}
        {/each}
      </svg>
      <ul>
        {#each marks as { name, won, detail }, index (name)}
          {@const step = layout?.steps[index]}
          <li
            class="mark"
            class:won={won && reached(index)}
            style:left={step && `${step.x}px`}
            style:width={step && `${step.width}px`}
            style:height={step && `${step.height}px`}
          >
            <p class="name"><i class="star"></i><Upright text={name} /><span class="unseen">{won ? ", stella presa" : ", stella mancata"}</span></p>
            <p class="detail"><Upright text={detail} /></p>
          </li>
        {/each}
      </ul>
      {#if five && layout}
        <div class="hand" style:left="{landings.at(-1)?.[0]}px" style:bottom="{layout.goal.height - 70 * d}px"><HighFive /></div>
      {/if}
      <div
        class="goal"
        style:left={layout && `${layout.goal.x}px`}
        style:width={layout && `${layout.goal.width}px`}
        style:height={layout && `${layout.goal.height}px`}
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
      {#if layout}<Ball {x} {y} />{/if}
    {/if}
  </div>

  <Status {progress} gained={{ points: score.points, from: before.share, grown: after.number > before.number }} />
</main>

<style>
  .arrival {
    display: grid;
    grid-template-rows: auto minmax(27rem, 1fr) auto;
    min-height: var(--height);
  }

  .told {
    z-index: 1;
    grid-area: 1 / 1 / 3 / 2;
    align-self: start;
    width: fit-content;
    max-width: min(48rem, 56vw);
    margin: calc(44 * var(--d)) var(--margin) 0;
  }

  h1 {
    font-size: min(max(3.5rem, calc(118 * var(--d))), 8.3vw);
    letter-spacing: -0.04em;
  }

  h1:focus-visible {
    outline: 0;
  }

  .told p {
    max-width: 36em;
    margin-top: calc(14 * var(--d));
    font-size: max(1.125rem, calc(24 * var(--d)));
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

  .mark,
  .goal {
    position: absolute;
    bottom: 0;
    background: var(--later);
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  .mark {
    display: grid;
    align-content: start;
    container-type: inline-size;
    padding: calc(20 * var(--d)) 0.5rem 0 max(0.75rem, calc(20 * var(--d)));
    transition: background-color 120ms;
  }

  .mark.won {
    background: var(--done);
    color: var(--on-done);
  }

  .name {
    font-size: min(max(1.375rem, calc(36 * var(--d))), 14cqi);
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }

  .star {
    display: inline-block;
    width: 0.86em;
    height: 0.86em;
    margin-right: 0.24em;
    background: color-mix(in oklab, var(--later), var(--ink) 24%);
    clip-path: polygon(50% 0, 64% 32%, 98% 35%, 72% 58%, 80% 92%, 50% 74%, 20% 92%, 28% 58%, 2% 35%, 36% 32%);
    transform: skewX(calc(-1 * var(--lean)));
  }

  .won .star {
    background: currentcolor;
    animation: win 260ms cubic-bezier(0.2, 0.8, 0.4, 1);
  }

  @keyframes win {
    40% {
      transform: skewX(calc(-1 * var(--lean))) scale(1.7);
    }
  }

  .detail {
    margin-top: calc(8 * var(--d));
    font-size: max(1rem, calc(20 * var(--d)));
    line-height: 1.3;
  }

  .hand {
    position: absolute;
    translate: -50% 0;
    transform: translateY(105%);
    transition: transform 260ms cubic-bezier(0.2, 0.7, 0.3, 1);
  }

  .landed .hand {
    transform: none;
  }

  .goal {
    z-index: 1;
    background: var(--strike);
    color: var(--on-strike);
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

    /* What leans needs room on its left, for the corner at the top. */
    .mark,
    .goal {
      position: relative;
      max-width: 34rem;
    }

    .mark {
      margin: 0 0 6px 1.75rem;
      padding: 0.75rem 1.25rem;
    }

    .name {
      font-size: 1.5rem;
    }

    .goal {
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
    .won .star {
      animation: none;
    }

    .mark,
    .hand {
      transition: none;
    }
  }
</style>
