<script lang="ts">
  import { go } from "../../app/router.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import Stars from "../../look/Stars.svelte";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import { hands } from "./hands.svelte";
  import type { Item } from "./items";

  const { item }: { item: Item } = $props();
</script>

<!-- What the white thing says: what to do now, and the space bar. -->
<div class="strike today">
  <h2 style:--letters={item.name.length}><Upright text={item.name} /></h2>
  <p>
    {#if item.time}<Upright text={item.time} />{/if}
    {#if item.time && item.task}<br />{/if}
    <Upright text={item.task} />
  </p>
  <div class="prizes">
    {#if item.stars !== undefined}<Stars won={item.stars} label={item.stars > 0 ? m.path_stars({ won: item.stars }) : m.path_to_win()} />{/if}
  </div>
  {#if hands.typing}
    <SpaceBar label={item.begun ? m.lesson_continue() : m.path_start()} onpress={() => item.place && go(`/type/${item.place}`)} />
  {:else}
    <p class="touch"><Upright text={m.path_touch()} /></p>
  {/if}
</div>

<style>
  .today {
    grid-template-rows: auto auto minmax(0, 1fr) auto;
    animation: appear 200ms;
  }

  /* The title of a chapter can be a whole sentence. */
  .today > p:not(.touch) {
    /* A word that stands up leans out of its line, and would be cut. */
    margin: 0 -0.5em -0.2em;
    padding: 0 0.5em 0.2em;
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 4;
    line-clamp: 4;
  }

  /* Three stars to win, still pale. */
  .prizes {
    --missing: light-dark(var(--later), color-mix(in oklab, var(--strike), var(--later) 35%));

    align-self: center;
    font-size: max(1.375rem, calc(36 * var(--d)));
    line-height: 1;
  }

  .today .touch {
    font-size: 1.0625rem;
    line-height: 1.25;
  }

  @keyframes appear {
    from {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .today {
      animation: none;
    }
  }
</style>
