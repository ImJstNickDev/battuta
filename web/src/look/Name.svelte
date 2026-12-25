<script lang="ts">
  import type { Snippet } from "svelte";
  import Disc from "./Disc.svelte";
  import Plate from "./Plate.svelte";
  import { titleOf } from "./titles";

  interface Props {
    name: string;
    /** Ids of the shop. A `Person` of the API can be spread here. */
    ball?: string;
    title?: string;
    plate?: string;
    me?: boolean;
    /** What the row says about them, at its right end: a speed, a number of days. */
    children?: Snippet;
  }

  const {
    name,
    ball = "plain",
    title = "",
    plate = "plain",
    me = false,
    children,
  }: Props = $props();

  const words = $derived(titleOf(title));
</script>

<!-- Somebody, as the others see them: the ball, the name, a few words, and what stands behind. -->
<div class="somebody" class:me aria-current={me || undefined}>
  <Plate look={plate} {me} />
  <span class="ball"><Disc look={ball} /></span>
  <p class="name">
    <b>{name}</b>{#if words}<span class="unseen">, </span><small>{words}</small>{/if}
  </p>
  {#if children}<div class="more">{@render children()}</div>{/if}
</div>

<style>
  /* What leans needs room at its left, for its top corner. */
  .somebody {
    position: relative;
    display: flex;
    gap: 0.75rem;
    align-items: center;
    min-width: 0;
    min-height: 4.75rem;
    padding: 0.5rem 1.5rem 0.625rem 2.25rem;
  }

  .me {
    color: var(--on-you);
  }

  /* The ball that everybody has is petrol too, as the row. */
  .me .ball {
    --you: var(--on-you);
  }

  .ball {
    position: relative;
    flex: none;
    width: 2.75rem;
  }

  .name {
    position: relative;
    min-width: 0;
    line-height: 1.2;
  }

  b {
    display: block;
    font-size: 1.625rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
    overflow-wrap: anywhere;
  }

  small {
    display: block;
    font-size: 1.125rem;
  }

  .more {
    position: relative;
    margin-left: auto;
    text-align: right;
  }

  @media (max-width: 640px) {
    /* Beside a long name there is no room: what the row says goes below it. */
    .somebody {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-content: center;
      gap: 0 0.5rem;
      padding: 0.5rem 1.375rem 0.625rem 1.75rem;
    }

    .ball {
      grid-row: span 2;
      width: 2.25rem;
    }

    .name:last-child {
      grid-row: span 2;
    }

    .more {
      margin-left: 0;
      text-align: left;
    }

    b {
      font-size: 1.25rem;
    }

    small {
      font-size: 1rem;
    }
  }
</style>
