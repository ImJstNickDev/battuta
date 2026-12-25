<script lang="ts">
  import Header from "../../app/Header.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import Stairs from "../../look/Stairs.svelte";
  import Stars from "../../look/Stars.svelte";
  import Upright from "../../look/Upright.svelte";

  const { ground }: { ground: string } = $props();

  const STOPS = ["Dai, giù", "Fila", "Laghi", "Pioggia", "Sprint", "Sfida"];
</script>

<div class="battuta {ground}">
  <Header here="path" />
  <h1>La riga centrale</h1>
  <p>Le dita tornano sempre qui, e da qui arrivano a tutte le altre lettere.</p>
  <div class="steps">
    <Stairs count={STOPS.length} here={2} need={300}>
      {#snippet step(index, state)}
        {@const name = STOPS[index] ?? ""}
        {#if state === "now"}
          <div class="strike">
            <h2 style:--letters={name.length}><Upright text={name} /></h2>
            <p><Upright text="Due minuti" /></p>
            <SpaceBar label="Premi spazio per cominciare" onpress={() => {}} />
          </div>
        {:else}
          <div class="sign">
            <b><Upright text={name} /></b><br />
            {#if state === "done"}<Stars won={index + 2} label="" />{:else}<Upright text="due minuti" />{/if}
          </div>
        {/if}
      {/snippet}
    </Stairs>
  </div>
</div>

<style>
  .battuta {
    display: grid;
    grid-template-rows: auto auto auto 1fr;
    height: var(--height);
  }

  h1,
  p {
    margin: 0 var(--margin);
  }

  h1 {
    font-size: calc(68 * var(--d));
  }

  .steps {
    display: grid;
  }

  .sign {
    padding: calc(14 * var(--d)) calc(18 * var(--d));
    line-height: 1.25;

    --missing: color-mix(in oklab, var(--done), var(--on-done) 34%);
  }

  .strike p {
    margin: 0;
  }
</style>
