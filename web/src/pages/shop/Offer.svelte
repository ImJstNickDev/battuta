<script lang="ts">
  import type { Snippet } from "svelte";
  import type { Slot } from "../../game/types";
  import Metronome from "../../look/Metronome.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import { keyboard } from "../../look/keyboard.svelte";
  import type { Good } from "./goods";
  import Line from "./Line.svelte";

  interface Props {
    slot: Slot;
    good: Good;
    /** What there is to know about it: what it costs, how long it takes, how it is won. */
    facts: readonly string[];
    /** How much of the way to it is behind. */
    share?: number | undefined;
    /** In place of the line of text. */
    sample?: Snippet | undefined;
    tempo: number;
    /** It has just been bought: one more press may be the habit. */
    busy: boolean;
    onpress: () => void;
    /** For what happens and goes away. */
    onagain?: (() => void) | undefined;
    /** Nothing to swing here. */
    still: boolean;
  }

  const { slot, good, facts, share, sample, tempo, busy, onpress, onagain, still }: Props =
    $props();

  /** The line of text. */
  let typing = $state(false);
  const label = $derived.by(() => {
    const kind = { kind: slot };
    if (good.state === "open") return keyboard.here ? m.shop_buy(kind) : m.shop_buy_touch(kind);
    if (good.state === "yours" && slot !== "pause")
      return keyboard.here ? m.shop_wear(kind) : m.shop_wear_touch(kind);
    return "";
  });
</script>

{#if !still}<div class="metronome"><Metronome {tempo} beating /></div>{/if}
<div class="strike">
  <h2 tabindex="-1" style:--letters={good.name.length}><Upright text={good.name} /></h2>
  <p>{#each facts as fact, index (index)}{#if index > 0}<br />{/if}<Upright text={fact} />{/each}</p>
  <div class="end">
    {#if sample}{@render sample()}{:else if slot !== "pause"}<div class="line"><Line loud={slot === "voice"} bind:begun={typing} /></div>{/if}
    {#if onagain}
      <span class="again"><TextButton label={slot === "voice" ? m.shop_hear() : m.shop_see()} onpress={onagain} /></span>
    {/if}
  </div>
  {#if label}<SpaceBar {label} busy={busy || typing} {onpress} />
  {:else if share !== undefined}<div class="bar" aria-hidden="true"><i style:width="{100 * share}%"></i></div>{/if}
</div>

<style>
  .metronome {
    --tall: calc(106 * var(--d));
    /* It stands on the step, on the ground of the page. */
    position: absolute;
    bottom: 100%;
    left: min(calc(50% + 92 * var(--d)), calc(100% - 100 * var(--d)));
    transform: skewX(calc(-1 * var(--lean)));
    transform-origin: 0 100%;
  }

  .strike {
    grid-template-rows: auto auto minmax(0, 1fr) auto;
  }

  h2:focus-visible {
    outline: none;
  }

  /* A long title goes on two lines before it becomes too small to read. */
  .strike h2 {
    font-size: max(
      1.375rem,
      min(max(2.5rem, calc(82 * var(--d))), calc(100cqi / ((0.56 + var(--spaced)) * var(--letters))))
    );
    white-space: normal;
  }

  .strike p {
    line-height: 1.3;
  }

  .end {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.25rem;
    align-items: baseline;
    align-self: center;
  }

  .line {
    /* Whole in the widest typeface. */
    font-size: min(max(1.5rem, calc(40 * var(--d))), 100cqi / 9);
  }

  .line > :global(p) {
    font-size: 1em;
  }

  /* It fills up where the button will be. */
  .bar {
    --thick: max(1.25rem, calc(24 * var(--d)));

    align-self: end;
    background: color-mix(in oklab, var(--strike), var(--on-strike) 16%);
    /* It stands in a box that leans. */
    transform: none;
  }

  .bar i {
    background: var(--on-strike);
  }

  /* As narrow as this only with the page enlarged four times: the words have to fit. */
  @media (max-width: 340px) {
    .strike {
      padding-inline: 0.875rem 0.5rem;
    }

    .strike :global(:is(p, button)) {
      padding-inline: 0.25rem;
      font-size: 1rem;
    }

    .line {
      font-size: 0.875rem;
    }
  }

  .again {
    transform: skewX(calc(-1 * var(--lean)));
    font-size: max(1.125rem, calc(24 * var(--d)));
  }
</style>
