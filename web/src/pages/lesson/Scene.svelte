<script lang="ts">
  import Disc from "../../look/Disc.svelte";
  import { toTitle } from "../../look/focus";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import Stairs from "../../look/Stairs.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import { widest, widestOfTwo } from "../path/items";
  import type { Scene } from "./scenes";

  const { scene, onpress }: { scene: Scene; onpress: () => void } = $props();

  const { ground, title, lead, behind, name, detail, ahead, looks, link } = $derived(scene);
  const here = $derived(behind.length);
  const steps = $derived([...behind, "", ...ahead]);
  /** The names have one size, for the longest of them. The last step has more room than the others. */
  const letters = $derived(Math.max(...steps.slice(0, -1).map(widest)));

  $effect(toTitle);
</script>

<svelte:head><title>{title} - Battuta</title></svelte:head>

<main class="battuta scene {ground}">
  <div class="told">
    <h1 aria-describedby={lead ? "lead next" : "next"}>{title}</h1>
    {#if lead}<p id="lead">{lead}</p>{/if}
    {#if link}<TextButton href={link.to} label={link.label} />{/if}
  </div>
  <div class="view">
    <Stairs count={steps.length} {here} from={here - 1} need={300} widest={190}>
      {#snippet step(index)}
        {@const look = looks?.[index - here]}
        {#if index === here}
          <div id="next" class="strike">
            <h2 style:--letters={Math.max(4, widestOfTwo(name))}><Upright text={name} /></h2>
            <p><Upright text={detail} /></p>
            {#if look}<span class="look"><Disc {look} /></span>{/if}
            <SpaceBar label={m.lesson_continue()} deaf={700} {onpress} />
          </div>
        {:else}
          {@const other = steps[index] ?? ""}
          <div class="name">
            <b style:--letters={Math.max(letters, widest(other))}><Upright text={other} /></b>
            {#if look}<span class="look"><Disc {look} /></span>{/if}
          </div>
        {/if}
      {/snippet}
    </Stairs>
  </div>
</main>

<style>
  .scene {
    display: grid;
    grid-template-rows: auto minmax(26rem, 1fr);
    grid-template-columns: minmax(0, 1fr);
    min-height: var(--height);
  }

  .told {
    z-index: 1;
    display: grid;
    gap: calc(14 * var(--d));
    justify-items: start;
    margin: calc(44 * var(--d)) var(--margin) 0;
    font-size: max(1.125rem, calc(26 * var(--d)));
  }

  .told p {
    max-width: 30em;
  }

  h1 {
    font-size: min(max(2.75rem, calc(104 * var(--d))), 12vw);
    letter-spacing: -0.025em;
    text-wrap: balance;
  }

  h1:focus-visible {
    outline: 0;
  }

  .view {
    display: grid;
    overflow: clip;
    overflow-clip-margin: 4.5rem;
    min-width: 0;
  }

  /* A long name takes two lines. */
  .scene .strike h2 {
    text-wrap: balance;
    white-space: normal;
  }

  .look {
    display: block;
    width: calc(76 * var(--d));
    margin: calc(12 * var(--d)) 0 0 calc(24 * var(--d));
    transform: skewX(calc(-1 * var(--lean)));
  }

  .strike .look {
    position: absolute;
    top: 0;
    right: calc(36 * var(--d));
    width: calc(96 * var(--d));
  }

  /* On a phone the name takes the whole step. */
  @media (max-width: 39rem) {
    .strike .look {
      top: 6rem;
    }
  }

  .name {
    position: absolute;
    inset: 0;
    /* The lines follow the slope: at the end of one there is as much room as at its beginning. */
    padding: calc(14 * var(--d)) max(0.5rem, calc(12 * var(--d))) 0 max(0.75rem, calc(18 * var(--d)));
    line-height: 1.2;
    container-type: inline-size;
  }

  .name b {
    display: block;
    font-size: max(0.8125rem, min(max(1rem, calc(21 * var(--d))), calc(100cqi / (0.58 * var(--letters)))));
    font-weight: 700;
  }
</style>
