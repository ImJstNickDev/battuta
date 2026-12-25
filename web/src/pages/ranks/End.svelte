<script lang="ts">
  import Page from "../../app/Page.svelte";
  import { inFigures } from "../../app/numbers";
  import { toTitle } from "../../look/focus";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import Climb from "./Climb.svelte";
  import { endingOf, type Result } from "./ending";
  import Goal from "./Goal.svelte";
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
  const { title, lead, won, arrived, again } = $derived(endingOf(result, app.settings.unit));
  const { standing } = $derived(after);

  const born = performance.now();
  const go = $derived({
    label: again ? m.ranks_again() : m.ranks_on(),
    onpress() {
      // One more space may be the habit after the last word. The button cannot count this: it
      // comes with the ball, which may still be climbing.
      if (performance.now() - born < 500) return;
      if (again) onagain();
      else onclose();
    },
  });

  $effect(toTitle);

  function onkeydown(event: KeyboardEvent): void {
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
        <p><Upright text={m.ranks_test_more({ left: after.placement })} /></p>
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
