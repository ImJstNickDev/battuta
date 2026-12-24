<script lang="ts">
  import type { Learner } from "../data/learner";
  import { wordmark, WORDMARK_WIDTH } from "./alphabet";
  import { HEIGHT } from "./letters";

  const { learner }: { learner: Learner } = $props();

  const SECTIONS = ["Oggi", "Prove", "Testi tuoi", "Codice", "Giochi", "Progressi"];
  /** What a phone can show: the rest needs a keyboard. */
  const READABLE = ["Oggi", "Progressi"];
</script>

<header>
  <!-- The name is set in the learner's own letters, like the alphabet below. -->
  <svg class="name" viewBox="0 0 {WORDMARK_WIDTH} {HEIGHT}" role="img" aria-label="Battuta">
    {#each wordmark(learner) as { x, d }, index (index)}
      <path {d} transform="translate({x})" />
    {/each}
  </svg>
  <nav aria-label="Sezioni">
    <ul>
      {#each SECTIONS as section, index (section)}
        <li class:typed={!READABLE.includes(section)}><a href={location.hash} aria-current={index === 0 ? "page" : undefined}>{section}</a></li>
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
    flex: none;
    height: 2.125rem;
    fill: currentColor;
    /* It has no descenders: its base line goes where the box ends. */
    translate: 0 19.4%;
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
    header {
      flex-wrap: wrap;
      gap: 0.75rem 1.5rem;
    }

    nav {
      flex-basis: 100%;
      order: 1;
    }

    ul {
      flex-wrap: wrap;
      gap: 0.25rem 1.25rem;
    }
  }

  @media (hover: none) and (pointer: coarse) {
    .typed {
      display: none;
    }
  }
</style>
