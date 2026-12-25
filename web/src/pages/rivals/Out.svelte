<script lang="ts">
  import type { Snippet } from "svelte";
  import Page from "../../app/Page.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import Stairs from "../../look/Stairs.svelte";
  import Upright from "../../look/Upright.svelte";

  interface Props {
    title: string;
    lead: string;
    /** What stands on the step, and what its button does. */
    name: string;
    label: string;
    onpress: () => void;
    /** Another way, below the lead. */
    told?: Snippet;
  }

  const { title, lead, name, label, onpress, told }: Props = $props();
</script>

<!-- There is nothing to do here: the way out is the one step of the page. -->
<Page over ground="pink" here="rivals" {title} {lead} {...told && { told }}>
  <Stairs count={6} here={0} tempo={60}>
    {#snippet step(index)}
      {#if index === 0}
        <div class="strike">
          <h2 style:--letters={name.length}><Upright text={name} /></h2>
          <p></p>
          <SpaceBar {label} {onpress} />
        </div>
      {/if}
    {/snippet}
  </Stairs>
</Page>
