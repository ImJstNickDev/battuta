<script lang="ts">
  import type { Learner } from "../data/learner";
  import { view } from "../view.svelte";
  import { stretchOf, wordmark } from "./alphabet";

  const { learner }: { learner: Learner } = $props();

  const SECTIONS = ["Oggi", "Prove", "Testi tuoi", "Codice", "Giochi", "Progressi"];
  const letters = $derived(wordmark(learner));
</script>

<header>
  <!-- The name is set in the learner's own letters, like the alphabet below. -->
  <p class="name" class:anybody={view.face === "anybody"} aria-label="Battuta">
    {#each letters as slot, index (index)}
      <span
        aria-hidden="true"
        style:width="{slot.width}em"
        style:font-stretch="{stretchOf(slot, view.face)}%"
        style:font-weight={slot.weight}>{slot.character}</span
      >
    {/each}
  </p>
  <nav aria-label="Sezioni">
    <ul>
      {#each SECTIONS as section, index (section)}
        <li><a href={location.hash} aria-current={index === 0 ? "page" : undefined}>{section}</a></li>
      {/each}
    </ul>
  </nav>
  <p class="person"><a href={location.hash}>Marta</a></p>
</header>

<style>
  header {
    display: flex;
    gap: 0 2.5rem;
    align-items: baseline;
    padding: 0.875rem 0;
  }

  .name {
    display: flex;
    font-family: "Inconsolata Wide", monospace;
    font-size: 1.75rem;
    font-kerning: none;
    line-height: 1;
  }

  .name.anybody {
    font-family: Anybody, sans-serif;
  }

  .name span {
    text-align: center;
  }

  ul {
    display: flex;
    gap: 1.75rem;
  }

  a {
    display: block;
    padding: 0.125rem 0;
    border-bottom: 3px solid transparent;
    color: inherit;
    text-decoration: none;
  }

  a:hover {
    border-color: var(--line);
  }

  a[aria-current] {
    border-color: var(--ink);
  }

  .person {
    margin-left: auto;
  }

  @media (max-width: 700px) {
    nav {
      display: none;
    }
  }
</style>
