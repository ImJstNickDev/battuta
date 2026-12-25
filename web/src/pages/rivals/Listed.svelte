<script lang="ts">
  import Emblem from "../../look/Emblem.svelte";
  import Name from "../../look/Name.svelte";
  import type { Climber } from "./Flight.svelte";

  const { people, label }: { people: readonly Climber[]; label: string } = $props();
</script>

<!-- Everybody, for when the steps have no room. -->
<ol aria-label={label}>
  {#each people as { person, place, me, told, standing } (person.name)}
    <li value={place} class:me>
      <b>{place ?? ""}</b>
      <Name name={person.name} ball={person.ball} title={person.title} plate={person.plate} {me}>
        <span class="told">{#if standing}<Emblem {standing} size={34} />{/if}{told}</span>
      </Name>
    </li>
  {/each}
</ol>

<style>
  ol {
    display: grid;
    gap: 0.375rem;
    max-width: 52rem;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: 2.5ch minmax(0, 1fr);
    gap: 0.5rem;
    align-items: center;
  }

  /* Others are ink, unless they wear something. */
  li:not(.me) {
    --you: var(--done);
  }

  .told {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }

  b {
    font-size: 1.625rem;
    font-weight: 800;
    text-align: right;
  }
</style>
