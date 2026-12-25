<script lang="ts">
  import { go } from "../../app/router.svelte";
  import Stars from "../../look/Stars.svelte";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import type { Item } from "./items";

  interface Props {
    item: Item;
    /** The ball has been here. */
    done: boolean;
    /** The arrows begin here, when no white step holds the focus. */
    entry?: boolean;
  }

  const { item, done, entry = false }: Props = $props();
</script>

{#snippet words()}
  <span class="name" class:whole={item.name.length < 9}><Upright text={item.name} /></span>
  {#if done && item.stars !== undefined}
    <span class="won"><Stars won={item.stars} label={m.path_stars({ won: item.stars })} /></span>
  {:else if !done}
    <span class="hint"><Upright text={item.hint} /></span>
  {/if}
{/snippet}

<!-- What is written on a small step, or on a small key. The arrows go from one to the next: Tab
     would have to pass through all of them. -->
{#if item.place}
  <button type="button" class="sign" tabindex={entry ? 0 : -1} data-stop onclick={() => go(`/type/${item.place}`)}>
    {@render words()}
  </button>
{:else}
  <div class="sign">{@render words()}</div>
{/if}

<style>
  .sign {
    position: absolute;
    inset: 0;
    display: grid;
    gap: calc(4 * var(--d)) 0;
    align-content: start;
    width: 100%;
    padding: calc(14 * var(--d)) 0 0 max(0.625rem, calc(12 * var(--d)));
    line-height: 1.25;
    container-type: inline-size;
  }

  /* The view says how large, and all the names of a row are as large as the longest one allows. */
  .name {
    font-size: max(1rem, min(calc(var(--name) * var(--d)), calc(100cqi / (0.62 * var(--letters)))));
    font-weight: 700;
    line-height: 1.15;
  }

  .hint {
    font-size: max(1rem, min(calc(0.83 * var(--name) * var(--d)), calc(100cqi / (0.6 * var(--letters)))));
  }

  .name:not(.whole) {
    padding-right: 0.25em;
  }

  .whole {
    white-space: nowrap;
  }

  .won {
    font-size: max(0.875rem, min(calc((var(--name) - 3) * var(--d)), calc(100cqi / 4.4)));
    white-space: nowrap;
  }

  button {
    --missing: color-mix(in oklab, var(--done), var(--on-done) 34%);
  }

  button:hover {
    background: color-mix(in oklab, currentcolor 16%, transparent);
  }
</style>
