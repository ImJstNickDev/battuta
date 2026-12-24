<script lang="ts">
  import { onMount } from "svelte";
  import { type Arrival, PRECISE } from "../data/progress.svelte";
  import { nextStanding, speedOf, standingName } from "../data/ranks";
  import HighFive from "./HighFive.svelte";
  import Key from "./Key.svelte";
  import Metronome from "./Metronome.svelte";
  import SpaceBar from "./SpaceBar.svelte";
  import "./theme.css";

  interface Props {
    arrival: Arrival;
    /** Colour of the unit that has just been opened. */
    ground: string;
    tempo: number;
    onclose: () => void;
    onagain: () => void;
  }

  const { arrival, ground, tempo, onclose, onagain }: Props = $props();
  const { score, marks, before, after, opened, promoted, missed, stop } = $derived(arrival);

  const whole = new Intl.NumberFormat("it-IT", { useGrouping: "always" });
  const grown = $derived(after.number > before.number);
  const title = $derived.by(() => {
    if (missed) return "Ci sei quasi";
    if (promoted) return `${standingName(promoted)}!`;
    if (stop.kind === "challenge") return "Sfida vinta!";
    return marks.every(({ won }) => won) ? "Batti cinque!" : "Tappa finita!";
  });
  const lead = $derived.by(() => {
    if (opened) return `Hai aperto ${opened.title}. ${opened.gain}`;
    if (missed && stop.kind === "exam") return "Riprova quando vuoi: il grado che hai non si perde.";
    if (missed) return `Per passare servono ${PRECISE} lettere giuste su 100. Riprova quando vuoi.`;
    const next = promoted && nextStanding(promoted);
    if (next) return `È il tuo nuovo grado. Per ${standingName(next)} servono ${speedOf(next)} parole al minuto.`;
    return "";
  });

  /** The points run up while the bar grows. */
  let counted = $state(0);
  onMount(() => {
    const { points } = score;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      counted = points;
      return;
    }
    const begin = performance.now() + 1150;
    let frame = requestAnimationFrame(function count(now) {
      const share = Math.min(1, Math.max(0, (now - begin) / 650));
      counted = Math.round(points * share);
      if (share < 1) frame = requestAnimationFrame(count);
    });
    return () => cancelAnimationFrame(frame);
  });

  const focused = (heading: HTMLElement) => heading.focus({ preventScroll: true });
</script>

<main class="battuta arrival {opened ? `opened ${ground}` : 'yours'}">
  <div class="told">
    <h1 tabindex="-1" {@attach focused}>{title}</h1>
    {#if lead}<p class="lead">{lead}</p>{/if}

    <ul>
      {#each marks as { name, won, detail }, index (name)}
        <li class:won style:--turn={index}>
          <span class="cap">
            <Key width={124} height={88} depth={16} radius={13} pressed={!won} />
            {#if won}<svg class="tick" viewBox="0 0 42 32" aria-hidden="true"><path d="M5 17l12 11L37 5" /></svg>{/if}
          </span>
          <strong>{name}<span class="unseen">{won ? ", fatto" : ", non ancora"}</span></strong>
          <span>{detail}</span>
        </li>
      {/each}
    </ul>

    <div class="points">
      <p class="gained" style:min-width="{whole.format(score.points).length + 1}ch"><span aria-hidden="true">+{whole.format(counted)}</span><span class="unseen">{score.points} punti</span></p>
      {#key after.number}
        <div class="badge" class:grown><Key width={60} height={56} depth={9} radius={9} /><b>{after.number}</b></div>
      {/key}
      <div class="way">
        <div class="bar"><i style:--from="{100 * (grown ? 0 : before.share)}%" style:--to="{100 * after.share}%"></i></div>
        {#if grown}
          <p class="grown"><strong>Livello {after.number}!</strong>{after.name === before.name ? "" : ` Ora il tuo nome è ${after.name}.`}</p>
        {:else}
          <p><strong>Livello {after.number}.</strong> Ancora {whole.format(after.missing)} punti al livello {after.number + 1}</p>
        {/if}
      </div>
    </div>
    <p class="advice">{score.advice}</p>
  </div>

  <!-- A rank has its metronome, a stop has a hand. What went wrong has nothing to show. -->
  <div class="figure">
    {#if promoted}<Metronome size={440} {tempo} beating />{:else if !missed}<HighFive />{/if}
  </div>

  <div class="press">
    <SpaceBar deaf={900} onpress={missed ? onagain : onclose}>
      {missed ? "Spazio per riprovare" : "Spazio per continuare"}
    </SpaceBar>
    {#if missed}<button type="button" class="back" onclick={onclose}>Torna indietro</button>{/if}
  </div>
</main>

<style>
  .arrival {
    display: grid;
    grid-template-rows: 1fr auto;
    min-height: var(--height);
    padding: calc(72 * var(--d)) var(--margin) calc(28 * var(--d));
    animation: flood 420ms cubic-bezier(0.3, 0, 0.2, 1);
  }

  /* A stop floods the window with the colour of what is yours; a new unit, with its own. */
  .yours {
    --ground: light-dark(#00606b, #003a42);
    --ink: #fde8e2;
    --mine: var(--go);
    --mine-side: var(--go-side);
    --key-side: light-dark(#003f48, #00222a);
    --case: #f6c8bf;
    --window: var(--ground);
    --rod: var(--go);
    --hand: #f6c8bf;
    --rays: var(--go);
  }

  .opened {
    --hand: var(--mine);
    --rays: var(--ink);
  }

  @keyframes flood {
    from {
      clip-path: polygon(0 0, 0 0, 0 100%, 0 100%);
    }

    to {
      clip-path: polygon(0 0, 150% 0, 200% 100%, 0 100%);
    }
  }

  .told {
    z-index: 1;
    max-width: 56rem;
  }

  h1 {
    font-size: clamp(3rem, calc(116 * var(--d)), 9rem);
    letter-spacing: -0.035em;
  }

  h1:focus-visible {
    outline: 0;
  }

  .lead {
    margin-top: calc(18 * var(--d));
    font-size: 1.5rem;
  }

  ul {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.5rem;
    margin-top: calc(40 * var(--d));
  }

  li {
    --face: var(--key-side);
    --side: var(--key-side);

    display: grid;
    justify-items: start;
    align-content: start;
  }

  .won {
    --face: var(--go);
    --side: var(--go-side);
  }

  .won .cap {
    animation: land 260ms calc(300ms + 260ms * var(--turn)) cubic-bezier(0.3, 0, 0.3, 1.4) backwards;
  }

  @keyframes land {
    from {
      opacity: 0;
      transform: translateY(-1.5rem) scale(1.25);
    }
  }

  .cap {
    position: relative;
    margin-bottom: calc(10 * var(--d));
  }

  .tick {
    position: absolute;
    inset: 0 0 calc(16 * var(--d));
    width: calc(54 * var(--d));
    margin: auto;
    fill: none;
    stroke: var(--on-go);
    stroke-width: 8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  li strong {
    font-size: 1.875rem;
    line-height: 1.2;
  }

  .points {
    display: flex;
    gap: 1.75rem;
    align-items: center;
    margin-top: calc(36 * var(--d));
  }

  .gained {
    color: var(--mine);
    font-size: 3.75rem;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    line-height: 1;
  }

  /* The same badge as on the path. */
  .badge {
    --face: var(--mine);
    --side: var(--mine-side);
    --d: 1px;

    position: relative;
    flex: none;
    color: var(--ground);
  }

  .badge b {
    position: absolute;
    inset: 0 0 9px;
    display: grid;
    place-content: center;
    font-size: 1.75rem;
    font-weight: 800;
  }

  .badge.grown {
    animation: land 320ms 1800ms cubic-bezier(0.3, 0, 0.3, 1.4) backwards;
  }

  .way {
    flex: 0 1 31rem;
  }

  .grown {
    font-size: 1.5rem;
  }

  .grown strong {
    color: var(--mine);
  }

  .bar {
    height: 1.375rem;
    margin-bottom: 0.5rem;
  }

  .bar i {
    transform: translateX(calc(var(--to) - 100%));
    animation: grow 650ms 1150ms ease-out backwards;
  }

  @keyframes grow {
    from {
      transform: translateX(calc(var(--from) - 100%));
    }
  }

  .advice {
    min-height: 1.4em;
    margin: calc(20 * var(--d)) 0;
    font-size: 1.375rem;
  }

  .figure {
    position: absolute;
    right: calc(var(--margin) + 10 * var(--d));
    bottom: calc(150 * var(--d));
  }

  /* The arm comes from below. */
  .figure:has(:global(.hand)) {
    right: calc(var(--margin) - 20 * var(--d));
    bottom: 0;
  }

  .press {
    z-index: 1;
    display: grid;
    gap: 0.5rem;
    justify-items: center;
    width: min(35rem, 100%);
    margin: 0 auto;
  }

  .back {
    text-decoration: underline 1px;
    text-underline-offset: 0.25em;
  }

  @media (max-width: 1100px) {
    .figure {
      display: none;
    }
  }

  @media (max-width: 700px) {
    .arrival {
      --d: clamp(0.6px, calc(var(--height) / 1060), 1px);
    }

    h1 {
      font-size: min(5.5rem, 17vw);
    }

    ul {
      grid-template-columns: minmax(0, 1fr);
      gap: 1rem;
    }

    li {
      grid-template-columns: auto minmax(0, 1fr);
      gap: 0 1rem;
      align-content: center;
    }

    .cap {
      grid-row: 1 / 3;
      margin: 0;
    }

    .points {
      flex-wrap: wrap;
      gap: 0.75rem 1.5rem;
    }

    .way {
      flex-basis: 100%;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .arrival,
    .won .cap,
    .badge.grown,
    .bar i {
      animation: none;
    }
  }
</style>
