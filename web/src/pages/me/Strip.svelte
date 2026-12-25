<script lang="ts" module>
  export interface Slice {
    readonly key: string;
    readonly value: number;
    readonly on?: boolean;
    readonly name: string;
  }
</script>

<script lang="ts">
  import Upright from "../../look/Upright.svelte";
  import { count } from "./say";

  const { items, label }: { items: readonly Slice[]; label: string } = $props();
</script>

<!-- One bar cut into a few parts, each with its name on it or under it. -->
<ul aria-label={label}>
  {#each items as { key, value, on = false, name } (key)}
    <li class:on style:flex-grow={value}>
      <b><Upright text={count(value)} /></b>
      <span><Upright text={name} /></span>
    </li>
  {/each}
</ul>

<style>
  ul {
    --tall: max(5rem, calc(92 * var(--d)));

    display: flex;
    gap: 4px;
    padding-left: calc(var(--tall) * 5 / 12);
  }

  li {
    flex: 1 1 0;
    min-width: min-content;
    height: var(--tall);
    padding: 0.5rem 0.75rem 0 1.125rem;
    background: var(--later);
    line-height: 1.15;
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  .on {
    background: var(--done);
    color: var(--on-done);
  }

  b {
    display: block;
    font-size: 2rem;
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.1;
  }

  span {
    white-space: nowrap;
  }

  @media (max-width: 640px) {
    li {
      padding: 0.5rem 0.25rem 0 0.75rem;
    }

    b {
      font-size: 1.5rem;
    }

    span {
      font-size: 1rem;
    }
  }
</style>
