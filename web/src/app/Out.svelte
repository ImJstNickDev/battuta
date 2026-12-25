<script lang="ts">
  import type { Snippet } from "svelte";
  import SpaceBar from "../look/SpaceBar.svelte";
  import Stairs from "../look/Stairs.svelte";
  import Upright from "../look/Upright.svelte";
  import { app } from "../state/app.svelte";
  import { type Section, SECTIONS } from "./Header.svelte";
  import Page, { type Ground } from "./Page.svelte";

  interface Props {
    ground: Ground;
    /** The section that has nothing to show. */
    here?: Section;
    title: string;
    lead: string;
    /** What stands on the white step, and what its button does. */
    name: string;
    label: string;
    onpress: () => void;
    /** Milliseconds before the space bar listens, after a text. */
    deaf?: number;
    /** Another way, below the lead. */
    told?: Snippet;
  }

  const { ground, here, title, lead, name, label, onpress, deaf = 0, told }: Props = $props();

  // If not even the data of the person could be opened, there is nowhere else to go.
  const others = $derived(
    app.ready ? SECTIONS.filter((one) => one.id !== here && one.name() !== name) : [],
  );
  const letters = $derived(Math.max(...others.map((one) => one.name().length)));
</script>

<!-- There is nothing to do here: every step leads to a page where there is. -->
<Page over {ground} {title} {lead} {...here && { here }} {...told && { told }}>
  <Stairs count={1 + (others.length || 4)} here={0} tempo={60}>
    {#snippet step(index)}
      {@const other = others[index - 1]}
      {#if index === 0}
        <div class="strike">
          <h2 class:long={name.length > 14} style:--letters={name.length > 14 ? undefined : name.length}><Upright text={name} /></h2>
          <p></p>
          <SpaceBar {label} {deaf} {onpress} />
        </div>
      {:else if other}<a href={other.href} style:--letters={letters}><Upright text={other.name()} /></a>{/if}
    {/snippet}
  </Stairs>
</Page>

<style>
  a {
    position: absolute;
    inset: 0;
    padding: calc(14 * var(--d)) 0 0 max(0.875rem, calc(24 * var(--d)));
    /* The longest name fits on its step, and all have the same size. */
    font-size: max(1.0625rem, min(calc(28 * var(--d)), calc(var(--narrow) / var(--letters) / 0.68)));
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.15;
    text-decoration: none;
  }

  a:hover {
    background: color-mix(in oklab, var(--later), var(--ink) 10%);
  }
</style>
