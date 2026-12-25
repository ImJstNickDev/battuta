<script lang="ts">
  import { onMount } from "svelte";
  import { inFigures } from "../../app/numbers";
  import Page from "../../app/Page.svelte";
  import { toTitle } from "../../look/focus";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import { JUMP, SEEN } from "../../look/stairs";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { soundEnd, soundOver } from "../../state/sounds";
  import Climb from "./Climb.svelte";
  import { endingOf, type Result } from "./ending";
  import Goal from "./Goal.svelte";
  import { rulesOf } from "./speeds";
  import Trials from "./Trials.svelte";

  interface Props {
    result: Result;
    /** Points given by the test: typing always gives some. */
    points: number;
    onagain: () => void;
    onclose: () => void;
  }

  const { result, points, onagain, onclose }: Props = $props();

  const { before, after, valid } = $derived(result);
  const { title, lead, won, arrived, next } = $derived(endingOf(result, app.settings.unit));
  const { standing } = $derived(after);

  /** The time ends in the middle of a word, and the hands go on for a while: their spaces are not an
      answer. Counted here, because the button comes with the ball, which may still be climbing. */
  const STILL = 800;
  let last = performance.now();
  const go = $derived({
    label: { test: m.ranks_go, again: m.ranks_again, back: m.ranks_on }[next](),
    onpress() {
      if (performance.now() - last < STILL) return;
      if (next === "back") onclose();
      else onagain();
    },
  });

  $effect(toTitle);
  onMount(() => {
    // A new place sounds when its emblem is built.
    if (won && !arrived) void soundEnd({ stars: 1, wait: standing ? 0 : SEEN + JUMP });
    return soundOver;
  });

  function onkeydown(event: KeyboardEvent): void {
    if (event.key.length === 1 && event.key !== " ") last = performance.now();
    if (event.key === "Escape" && !event.repeat) onclose();
  }
</script>

<svelte:window {onkeydown} />

<div class="end" class:arrived>
  <Page ground={won ? "sun" : "mint"} over {title} {lead}>
    {#snippet told()}
      {#if points > 0}<p class="points">{`+${m.app_points({ count: points, points: inFigures(points) })}`}</p>{/if}
    {/snippet}
    {#if standing}
      <Climb {standing} from={before.standing ?? null}>
        <Goal rank={after} {standing} {valid} {...go} />
      </Climb>
    {:else}
      {@const next = m.ranks_test({ number: valid.length + 1 })}
      <Trials exams={valid} moved={won}>
        <h2 style:--letters={next.length}><Upright text={next} /></h2>
        <p><Upright text={rulesOf()} /></p>
        <SpaceBar {...go} />
      </Trials>
    {/if}
  </Page>
</div>

<style>
  /* The highest jumps begin where the title ends. */
  @media (min-width: 641px) {
    .end :global(.told > p) {
      max-width: 46vw;
    }
  }

  /* In a low window the emblem is as high as the words. */
  @media (max-height: 760px) and (min-width: 641px) {
    .end :global(.told > p) {
      max-width: 38vw;
    }
  }

  /* On a phone the ball and the emblem stand below the words, not over them. */
  @media (max-width: 640px) {
    .end :global(.told) {
      margin-bottom: 1.5rem;
    }
  }

  .arrived :global(h1) {
    font-size: min(max(3.25rem, calc(120 * var(--d))), 12vw);
  }

  .end .points {
    color: var(--you);
    font-size: max(1.75rem, calc(40 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.02em;
  }
</style>
