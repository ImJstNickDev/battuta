<script lang="ts">
  import { RANKS, type Standing, standingName } from "../data/ranks";
  import Metronome from "./Metronome.svelte";

  interface Props {
    here: "path" | "ranks";
    standing: Standing | undefined;
    onpath: () => void;
    onranks: () => void;
  }

  const { here, standing, onpath, onranks }: Props = $props();
</script>

<header>
  <p class="name">battuta</p>
  <nav aria-label="Sezioni">
    <ul>
      <li><button type="button" aria-current={here === "path" ? "page" : undefined} onclick={onpath}>Percorso</button></li>
      <!-- These pages do not exist yet. -->
      <li class="later" title="Arriva più avanti">Giochi</li>
      <li class="later" title="Arriva più avanti">Libero</li>
      <li><button type="button" aria-current={here === "ranks" ? "page" : undefined} onclick={onranks}>Gradi</button></li>
      <li class="later" title="Arriva più avanti">Progressi</li>
    </ul>
  </nav>
  <p class="person">
    {#if standing}
      <button type="button" class="rank" onclick={onranks}>
        <Metronome size={40} tempo={RANKS[standing.rank]?.tempo ?? 50} />
        {standingName(standing)}
      </button>
    {/if}
    Marta
  </p>
</header>

<style>
  header {
    position: absolute;
    z-index: 2;
    inset: 0 0 auto;
    display: flex;
    gap: 0 2.75rem;
    align-items: center;
    min-height: 4.5rem;
    padding: 0 var(--margin);
  }

  .name {
    font-size: 1.75rem;
    font-weight: 800;
    letter-spacing: -0.02em;
  }

  ul {
    display: flex;
    gap: 2rem;
  }

  li,
  nav button {
    padding: 0.25rem 0;
  }

  li:has(button) {
    padding: 0;
  }

  nav button {
    border-bottom: 4px solid transparent;
  }

  nav button:hover {
    border-color: var(--key-side);
  }

  nav button[aria-current] {
    border-color: var(--ink);
    font-weight: 700;
  }

  .later {
    color: color-mix(in oklab, var(--ink), var(--ground) 45%);
  }

  .person {
    display: flex;
    gap: 1.75rem;
    align-items: center;
    margin-left: auto;
  }

  .rank {
    display: flex;
    gap: 0.625rem;
    align-items: center;
    font-weight: 700;
  }

  @media (max-width: 860px) {
    .later {
      display: none;
    }
  }

  @media (max-width: 560px) {
    header {
      flex-wrap: wrap;
      padding-top: 0.75rem;
    }

    nav {
      order: 1;
      flex-basis: 100%;
    }
  }
</style>
