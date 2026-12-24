<script lang="ts">
  import { onMount } from "svelte";
  import { UNITS } from "../data/course";
  import type { Progress } from "../data/progress.svelte";
  import { RANKS } from "../data/ranks";
  import { FOOT, groundOf, HEIGHT, placeOf, ROADS, WIDTH } from "./geography";
  import Header from "./Header.svelte";
  import Key from "./Key.svelte";
  import Metronome from "./Metronome.svelte";
  import SpaceBar from "./SpaceBar.svelte";
  import Status from "./Status.svelte";
  import "./theme.css";

  interface Place {
    readonly unit: number;
    readonly stop: number;
  }

  interface Props {
    progress: Progress;
    /** The stop just left: the page opens there, and then moves on. */
    from: Place | undefined;
    onopen: (place: Place) => void;
    onranks: () => void;
  }

  const { progress, from, onopen, onranks }: Props = $props();

  const LENGTH = UNITS.length * WIDTH + 200;

  let map: HTMLElement;
  let path: HTMLElement;
  // svelte-ignore state_referenced_locally
  let here = $state.raw<Place>(from ?? { unit: progress.unit, stop: progress.stop });
  let down = $state(false);

  const [x, y] = $derived(placeOf(here.unit, here.stop));
  const current = $derived(UNITS[here.unit]?.stops[here.stop]);

  /** Brings the current stop near the middle of the window. "auto" glides, unless the system asks for less motion. */
  function follow(behavior: ScrollBehavior): void {
    const scale = path.offsetWidth / LENGTH;
    map.scrollTo({ left: x * scale - 0.486 * map.clientWidth, behavior });
  }

  onMount(() => {
    // The drawing grows with the window: its sizes change, and what was in the middle has moved.
    const resized = new ResizeObserver(() => follow("instant"));
    resized.observe(map);
    resized.observe(path);
    return () => resized.disconnect();
  });

  onMount(() => {
    follow("instant");
    const next = { unit: progress.unit, stop: progress.stop };
    if (next.unit === here.unit && next.stop === here.stop) return;
    const leaving = setTimeout(() => {
      here = next;
      requestAnimationFrame(() => follow("auto"));
    }, 450);
    return () => clearTimeout(leaving);
  });

  const stateOf = (unit: number, stop: number) => {
    const distance = 10 * (unit - here.unit) + stop - here.stop;
    if (distance === 0) return "now";
    return distance < 0 ? "done" : "closed";
  };

  /** The arrows go from stop to stop: Tab would have to pass through all of them. */
  function onkeydown(event: KeyboardEvent): void {
    const step = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (!step || (event.target instanceof Element && event.target.closest("form"))) return;
    event.preventDefault();
    const stops = [...path.querySelectorAll<HTMLElement>(".stop button:enabled")];
    const at = stops.findIndex((stop) => stop === document.activeElement);
    const next = stops[at < 0 ? stops.length - 1 + Math.min(0, step) : at + step];
    next?.focus({ preventScroll: true });
    next?.scrollIntoView({ block: "nearest", inline: "center" });
  }

  /** A wheel goes up and down, the path goes across. */
  function onwheel(event: WheelEvent): void {
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.shiftKey || event.ctrlKey) return;
    map.scrollBy({ left: event.deltaY, behavior: "instant" });
  }
</script>

<svelte:window {onkeydown} />

<main class="battuta page {groundOf(here.unit)}">
  <Header here="path" standing={progress.standing} onpath={() => follow("auto")} {onranks} />

  <div class="map" bind:this={map} {onwheel}>
    <ol class="units" bind:this={path} style:width="calc({LENGTH} * var(--d))">
      {#each UNITS as unit, index (index)}
        {@const now = index === here.unit}
        <li
          class="unit {groundOf(index)}"
          class:first={index === 0}
          class:last={index === UNITS.length - 1}
          style:left="calc({index * WIDTH} * var(--d))"
          style:width="calc({WIDTH} * var(--d))"
          style:--foot="calc({FOOT} * var(--d))"
        >
          <div class="ground"></div>
          <div class="title" class:now class:leaving={now && current?.kind === "challenge"}>
            {#if now}<h1>{unit.title}</h1>{:else}<h2>{unit.title}</h2>{/if}
            {#if now}<p>{unit.gain}</p>{:else if index === here.unit + 1 && current?.kind !== "challenge"}<p>dopo la sfida</p>{/if}
          </div>
          <svg class="roads" viewBox="0 0 {WIDTH} {HEIGHT}" aria-hidden="true">
            {#each ROADS as road, stop (stop)}
              {#if index > 0 || stop > 0}
                <path class="road" d={road} />
                <path class="walked" class:done={stateOf(index, stop) !== "closed"} d={road} pathLength="1" />
              {/if}
            {/each}
          </svg>
          <ol class="stops">
            {#each unit.stops as stop, order (order)}
              {@const state = stateOf(index, order)}
              {@const [left, top] = placeOf(0, order)}
              {@const big = state === "now"}
              <li class="stop {state}" style:left="calc({left} * var(--d))" style:top="calc({top - 14} * var(--d))">
                <button
                  type="button"
                  disabled={state === "closed"}
                  tabindex={big ? 0 : -1}
                  aria-current={big ? "step" : undefined}
                  onclick={() => onopen({ unit: index, stop: order })}
                >
                  <span class="cap">
                    <Key
                      width={big ? 176 : 128}
                      height={big ? 128 : 92}
                      depth={big ? 22 : 14}
                      radius={big ? 16 : 12}
                      pressed={state === "done" || (big && down)}
                    />
                    {#if !big}
                      <span class="sign" aria-hidden="true">
                        {#if stop.kind === "rain"}
                          <span class="drops"><i></i><i></i><i></i></span>
                        {:else if stop.kind === "sentences"}
                          <span class="rows"><i></i><i></i><i></i></span>
                        {:else if stop.kind === "challenge"}
                          <svg class="flag" viewBox="0 0 44 48"><path d="M7 4l13 42" /><path d="M9 4h25l8 21H16z" /></svg>
                        {:else}{stop.sign}{/if}
                      </span>
                    {/if}
                  </span>
                  <span class="name">{stop.name}</span>
                  {#if state === "done"}
                    {@const marks = progress.marksOf(index, order)}
                    <span class="marks">
                      <span class="unseen">fatta, {marks} segni su 3</span>
                      {#each [1, 2, 3] as mark (mark)}<i class:won={mark <= marks}></i>{/each}
                    </span>
                  {:else if big}<span class="time">{stop.time}</span>{/if}
                </button>
              </li>
            {/each}
          </ol>
        </li>
      {/each}
      <li class="pawn" style:transform="translate(calc({x + 4} * var(--d)), calc({y + 6} * var(--d)))" aria-hidden="true">
        {#key here}
          <span class="hop"><Metronome size={176} tempo={RANKS[progress.standing?.rank ?? 0]?.tempo ?? 50} beating /></span>
        {/key}
      </li>
    </ol>
  </div>

  <Status {progress}>
    <SpaceBar bind:down onpress={() => onopen(here)}>
      {current?.kind === "challenge" ? "Spazio per la sfida" : "Spazio per cominciare"}
    </SpaceBar>
  </Status>
</main>

<style>
  .page {
    height: var(--height);
    min-height: 34rem;
  }

  /* There the bar at the foot takes more rows: the path has to end above it. */
  @media (max-width: 1100px) {
    .page {
      min-height: 42rem;
      --d: clamp(0.62px, calc((var(--height) - 5.5rem) / 810), 1.4px);
    }
  }

  @media (max-width: 560px) {
    .page {
      min-height: 48rem;
      --d: clamp(0.62px, calc((var(--height) - 11rem) / 810), 1px);
    }
  }

  .map {
    position: absolute;
    isolation: isolate;
    inset: 0;
    overflow: auto hidden;
    scroll-behavior: smooth;
    scrollbar-width: none;
  }

  .units,
  .stops {
    position: relative;
    height: 100%;
  }

  .unit {
    position: absolute;
    top: 0;
    height: 100%;
  }

  /* The edges between units lean like the keys. */
  .ground {
    position: absolute;
    inset: 0 calc(-1 * var(--foot) - 2px) 0 0;
    background: var(--ground);
    clip-path: polygon(
      0 0,
      calc(100% - var(--foot)) 0,
      100% 100%,
      var(--foot) 100%
    );
  }

  .first .ground {
    clip-path: polygon(0 0, calc(100% - var(--foot)) 0, 100% 100%, 0 100%);
  }

  .last .ground {
    right: -100vw;
    clip-path: polygon(0 0, 100% 0, 100% 100%, var(--foot) 100%);
  }

  .title {
    position: relative;
    z-index: 2;
    width: max-content;
    max-width: calc(100vw - 2 * var(--margin));
    margin-left: calc(116 * var(--d));
    padding-top: calc(108 * var(--d));
  }

  /* The current title stays in the window as long as its unit does. */
  .title.now {
    position: sticky;
    left: var(--margin);
  }

  .first .title {
    margin-left: var(--margin);
  }

  h1,
  h2 {
    font-size: calc(44 * var(--d));
    font-weight: 800;
    line-height: 1;
    letter-spacing: -0.02em;
  }

  h1 {
    font-size: calc(84 * var(--d));
  }

  .title p {
    margin-top: calc(10 * var(--d));
    font-size: max(1.0625rem, calc(19 * var(--d)));
  }

  .now p {
    font-size: max(1.125rem, calc(22 * var(--d)));
  }

  .roads {
    position: absolute;
    z-index: 1;
    top: 0;
    left: 0;
    width: 100%;
    height: calc(810 * var(--d));
    overflow: visible;
    pointer-events: none;
  }

  .road,
  .walked {
    fill: none;
    stroke: var(--key-side);
    stroke-width: 20;
  }

  .walked {
    stroke: var(--mine);
    stroke-dasharray: 1 1;
    stroke-dashoffset: 1;
    transition: stroke-dashoffset 600ms ease-in-out;
  }

  .walked.done {
    stroke-dashoffset: 0;
  }

  .stops {
    position: absolute;
    z-index: 2;
    inset: 0;
    pointer-events: none;
  }

  .stop {
    --face: var(--key);
    --side: var(--key-side);
    --text: var(--on-key);

    position: absolute;
    translate: -50% 0;
  }

  .stop button {
    display: grid;
    justify-items: center;
    width: max-content;
    color: var(--ink);
    line-height: 1.25;
    pointer-events: auto;
  }

  .stop button:disabled {
    cursor: default;
  }

  /* The middle of its face is on the road. */
  .stop {
    transform: translateY(calc(-46 * var(--d)));
  }

  .stop.now {
    transform: translateY(calc(-64 * var(--d)));
  }

  .done {
    --face: var(--mine);
    --side: var(--mine-side);
    --text: var(--on-mine);
  }

  .stop.now {
    --face: var(--go);
    --side: var(--go-side);
    --text: var(--on-go);
  }

  .cap {
    position: relative;
    display: block;
  }

  .sign {
    position: absolute;
    inset: 0 0 calc(14 * var(--d));
    display: grid;
    place-content: center;
    color: var(--text);
    font-size: calc(34 * var(--d));
    font-weight: 700;
    transition: translate 160ms ease-out;
  }

  .done .sign {
    translate: 0 calc(11 * var(--d));
  }

  /* The name stands below the lower edge of its key, which is further right. */
  .name,
  .marks,
  .time {
    translate: calc(19 * var(--d)) 0;
  }

  .name {
    margin-top: calc(10 * var(--d));
    font-size: max(1.0625rem, calc(20 * var(--d)));
    font-weight: 600;
  }

  .now .name {
    font-size: max(1.25rem, calc(27 * var(--d)));
    font-weight: 700;
  }

  .marks {
    display: flex;
    gap: calc(8 * var(--d));
    margin-top: calc(8 * var(--d));
  }

  .marks i {
    width: calc(16 * var(--d));
    height: calc(13 * var(--d));
    border-radius: 2px;
    background: var(--key-side);
    transform: skewX(22.6deg);
  }

  .marks .won {
    background: var(--mine);
  }

  .drops,
  .rows {
    display: grid;
    gap: calc(6 * var(--d));
  }

  .rows i {
    width: calc(56 * var(--d));
    height: calc(7 * var(--d));
    border-radius: 9px;
    background: currentcolor;
  }

  .rows i:last-child {
    width: calc(36 * var(--d));
  }

  .flag {
    width: calc(44 * var(--d));
    fill: currentcolor;
    stroke: currentcolor;
    stroke-width: 5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  /* Three keys coming down. */
  .drops {
    grid-template-columns: repeat(3, auto);
    align-items: start;
  }

  .drops i {
    width: calc(22 * var(--d));
    height: calc(20 * var(--d));
    border-radius: calc(4 * var(--d));
    background: currentcolor;
    transform: skewX(22.6deg);
  }

  .drops i:nth-child(1) {
    margin-top: calc(20 * var(--d));
  }

  .drops i:nth-child(3) {
    margin-top: calc(34 * var(--d));
  }

  .pawn {
    position: absolute;
    z-index: 3;
    top: 0;
    left: 0;
    width: 0;
    height: 0;
    pointer-events: none;
    transition: transform 600ms cubic-bezier(0.45, 0, 0.55, 1);
  }

  .hop {
    position: absolute;
    bottom: 0;
    left: 0;
    translate: -50% 0;
    animation: hop 600ms;
  }

  @keyframes hop {
    0%,
    100% {
      transform: none;
      animation-timing-function: cubic-bezier(0.2, 0.7, 0.4, 1);
    }

    50% {
      transform: translateY(calc(-120 * var(--d)));
      animation-timing-function: cubic-bezier(0.6, 0, 0.8, 0.3);
    }
  }

  /* There is room for one title: the one that the challenge opens. */
  @media (max-width: 1100px) {
    .leaving {
      visibility: hidden;
    }
  }

  @media (max-width: 560px) {
    .title {
      padding-top: 6.25rem;
    }

    h1 {
      font-size: min(calc(84 * var(--d)), 12vw);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .map {
      scroll-behavior: auto;
    }

    .hop {
      animation: none;
    }

    .pawn,
    .walked {
      transition: none;
    }
  }
</style>
