<script lang="ts">
  import params from "../../../../shared/params.json";
  import { onMount, type Snippet } from "svelte";
  import Header from "../../app/Header.svelte";
  import { groundOf } from "../../look/stairs";
  import { app } from "../../state/app.svelte";
  import { prepare } from "../lesson/prepare";
  import { type Row, widest } from "./items";
  import { road as bringRoad } from "./parts";
  import { cameFrom } from "./place";
  import { stand } from "./spot";
  import Steps from "./Steps.svelte";

  interface Props {
    title: string;
    /** What stands below the title. */
    told: Snippet;
    row: Row;
    /** The path of a language, or a branch, and the number of the unit along it. */
    way: string;
    unit: number;
  }

  const { title, told, row, way, unit }: Props = $props();

  const road = $derived(app.settings.path === "road");
  const letters = $derived(Math.max(...row.items.map(({ name }) => widest(name))));

  // The ball jumps once, when the page opens.
  let from = $state.raw(jump());
  onMount(() => {
    const jumped = setTimeout(() => (from = undefined), 1000);
    return () => clearTimeout(jumped);
  });

  function jump(): number | undefined {
    const place = row.items[row.here]?.place;
    if (!place) return undefined;
    const now = { way, unit, place };
    return cameFrom(stand(now), now, row.items.map((item) => item.place));
  }

  const view = $derived({
    row,
    from,
    tempo: params.ranks[app.rank.standing?.rank ?? 0]?.tempo ?? 0,
    entered: unit > 1,
    next: groundOf(unit),
  });

  $effect(() => prepare(row.items[row.here]?.place));

  /** The arrows go from stop to stop, as Tab does, from any place on the page. */
  function onkeydown(event: KeyboardEvent): void {
    const side = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (!side || event.ctrlKey || event.altKey || event.metaKey) return;
    const stops = [...document.querySelectorAll<HTMLElement>(".view [data-stop], .view .strike button")];
    if (stops.length === 0) return;
    event.preventDefault();
    const at = stops.findIndex((stop) => stop === document.activeElement);
    stops[at < 0 ? stops.length - 1 + Math.min(0, side) : at + side]?.focus();
  }
</script>

<svelte:window {onkeydown} />

<svelte:head><title>{title} - Battuta</title></svelte:head>

<div class="battuta page {groundOf(unit - 1)}" class:road>
  <Header here="path" />
  <main>
  <div class="told">
    <h1>{title}</h1>
    {@render told()}
  </div>
  <div class="view" style:--letters={letters}>
    {#if road}
      {#await bringRoad() then { default: Road }}<Road {...view} />{/await}
    {:else}
      <Steps {...view} />
    {/if}
  </div>
  </main>
</div>

<style>
  .page {
    display: grid;
    grid-template-rows: auto minmax(26rem, 1fr);
    grid-template-columns: minmax(0, 1fr);
    min-height: var(--height);
  }

  .page > :global(header) {
    grid-area: 1 / 1;
  }

  main {
    display: contents;
  }

  .road {
    grid-template-rows: auto minmax(max(30rem, calc(640 * var(--d))), 1fr);
  }

  .view {
    --name: 23;

    display: grid;
    grid-area: 2 / 1;
    overflow: clip;
    /* The ball of the logo and the steps share the air under the header. */
    overflow-clip-margin: 4.5rem;
    min-width: 0;
  }

  .road .view {
    grid-row: 1 / -1;
  }

  /* The ground of what comes next begins below it. */
  .road > :global(header) {
    background: var(--ground);
  }

  .told {
    z-index: 1;
    grid-area: 2 / 1;
    align-self: start;
    display: grid;
    gap: calc(12 * var(--d)) 0;
    width: fit-content;
    margin: calc(12 * var(--d)) var(--margin) 0;
    font-size: max(1.25rem, calc(18 * var(--d)));
  }

  h1 {
    font-size: max(2.25rem, calc(68 * var(--d)));
  }

  @media (max-height: 700px) {
    .told {
      gap: calc(6 * var(--d)) 0;
      margin-top: 0;
    }
  }

  /* No room for the title beside the steps: on a phone, on its side too, and in a low window. */
  @media (max-width: 640px), (max-height: 540px), (max-width: 1200px) and (max-height: 700px) {
    .page {
      grid-template-rows: auto auto minmax(24rem, 1fr);
    }

    /* The metronome stands below the words. */
    .road {
      grid-template-rows: auto auto minmax(27rem, 1fr);
    }

    .view {
      grid-row: 3;
    }
  }

  @media (max-width: 640px) {
    .told {
      font-size: 1.125rem;
    }
  }
</style>
