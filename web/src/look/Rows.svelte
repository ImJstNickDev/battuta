<script lang="ts" generics="Item">
  import type { Snippet } from "svelte";

  interface Props {
    /** What the list is, for who listens. */
    label: string;
    items: readonly Item[];
    key: (item: Item) => string | number;
    /** The large thing at the left: the first element is large, the ones after it are not. */
    row: Snippet<[item: Item, index: number]>;
    /** The one thing to do, at the right. An `Ask` opens below, as wide as the row. */
    action?: Snippet<[item: Item]>;
    /** The row of who is looking. */
    mine?: (item: Item) => boolean;
    /** Said when there is nothing. */
    none?: string;
  }

  const { label, items, key, row, action, mine, none = "" }: Props = $props();

  /**
   * Only a list as long as this one leaves out what is far away: its rows get their true height when
   * they come near, and what is below them moves.
   */
  const LONG = 50;
</script>

{#if items.length > 0}
  <!-- Safari forgets that a list without marks is a list. -->
  <ul role="list" aria-label={label} class:long={items.length >= LONG}>
    {#each items as item, index (key(item))}
      <li class:mine={mine?.(item)} aria-current={mine?.(item) || undefined}>
        <div class="row">{@render row(item, index)}</div>
        {#if action}{@render action(item)}{/if}
      </li>
    {/each}
  </ul>
{:else if none}<p>{none}</p>{/if}

<style>
  ul {
    /* The eye goes from the name to its action without losing the row. */
    max-width: 48rem;
  }

  li {
    /* Room for the focus and for the corners that lean out: in a long list a row is cut at its edges. */
    --room: 2.5rem;

    position: relative;
    z-index: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 2rem;
    align-items: center;
    margin: 0 calc(-1 * var(--room));
    padding: 0.625rem var(--room);
  }

  .long > li {
    contain-intrinsic-size: auto 4.5rem;
    content-visibility: auto;
  }

  .row {
    flex: 1 1 12rem;
    min-width: 0;
    overflow-wrap: anywhere;
    line-height: 1.25;
  }

  .row > :global(:first-child) {
    display: block;
    font-size: 1.75rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }

  /* You, in a list with others. */
  .mine {
    color: var(--on-you);
  }

  .mine::before {
    position: absolute;
    z-index: -1;
    inset: 2px 0.25rem 2px calc(var(--room) - 0.5rem);
    background: var(--you);
    content: "";
    /* The foot stays where the words begin, however tall the row is. */
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }
</style>
