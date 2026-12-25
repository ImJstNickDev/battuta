<script lang="ts">
  import type { Slot } from "../../game/types";
  import { inColours } from "../../look/colours/sets";
  import Disc from "../../look/Disc.svelte";
  import HighFive from "../../look/HighFive.svelte";
  import Metronome from "../../look/Metronome.svelte";
  import PartyShow from "../../look/PartyShow.svelte";
  import Plate from "../../look/Plate.svelte";
  import TrailShow from "../../look/TrailShow.svelte";
  import { bring } from "../../look/typefaces";
  import { m } from "../../paraglide/messages";

  interface Props {
    slot: Slot;
    /** Of the shop, or `plain`. */
    id: string;
  }

  const { slot, id }: Props = $props();

  const SOUNDS: Readonly<Record<string, () => string>> = {
    plain: m.shop_sound_plain,
    "voice.wood": m.shop_sound_wood,
    "voice.drops": m.shop_sound_drops,
    "voice.typewriter": m.shop_sound_typewriter,
    "voice.telegraph": m.shop_sound_telegraph,
    "voice.marimba": m.shop_sound_marimba,
    "voice.crickets": m.shop_sound_crickets,
    "voice.harp": m.shop_sound_harp,
    "voice.bells": m.shop_sound_bells,
    "voice.organ": m.shop_sound_organ,
  };
  const GROUNDS = ["sky", "pink", "mint", "lilac", "lime"];
</script>

<!-- What stands on a step: a thing of the shop, as small as its step. A title is only its words,
     and they are written on the step. -->
<div class={slot} aria-hidden="true">
  {#if slot === "ball"}<Disc look={id} />
  {:else if slot === "metronome"}<Metronome look={id} tempo={92} />
  {:else if slot === "colours"}
    <div class="set" {@attach inColours(id)}>
      {#each GROUNDS as ground (ground)}<i class="battuta {ground}"></i>{/each}
    </div>
  {:else if slot === "trail"}
    {#if id === "plain"}<Disc size="77%" />{:else}<TrailShow look={id} />{/if}
  {:else if slot === "party"}
    {#if id === "plain"}<HighFive />{:else}<PartyShow look={id} line={m.shop_line()} />{/if}
  {:else if slot === "voice"}<b>{SOUNDS[id]?.()}</b>
  {:else if slot === "typeface"}
    {#await bring(id) then}<b style:font-family='"{id}", "Atkinson Next", sans-serif'>Aa</b>{/await}
  {:else if slot === "plate"}<Plate look={id} />
  {:else if slot === "pause"}<i></i><i></i>{/if}
</div>

<style>
  div {
    --tall: var(--size);

    position: relative;
    display: grid;
    place-content: end center;
    width: var(--size);
    height: var(--size);
  }

  .ball,
  .trail,
  .party {
    display: block;
  }

  /* A picture of a jump is wider than a ball. */
  .trail,
  .party {
    width: calc(1.3 * var(--size));
  }

  .trail > :global(svg),
  .party > :global(svg) {
    margin: auto;
  }

  .set {
    display: flex;
    gap: 2px;
    width: calc(1.1 * var(--size));
    height: calc(0.75 * var(--size));
  }

  .set i {
    flex: 1;
    transform: skewX(var(--lean));
  }

  b {
    font-size: calc(0.42 * var(--size));
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.2;
    white-space: nowrap;
  }

  .typeface b {
    font-size: calc(0.62 * var(--size));
    letter-spacing: 0;
  }

  .plate {
    width: calc(1.2 * var(--size));
    height: calc(0.5 * var(--size));
  }

  /* Two blocks, as on every player. */
  .pause {
    display: flex;
    gap: 16%;
    place-content: center;
  }

  .pause i {
    width: 26%;
    background: var(--you);
    transform: skewX(var(--lean));
  }
</style>
