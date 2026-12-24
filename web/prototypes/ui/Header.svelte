<script lang="ts">
  import type { Progress } from "../data/progress.svelte";

  interface Props {
    here: "path" | "ranks";
    progress: Progress;
    onpath: () => void;
    onranks: () => void;
  }

  const { here, progress, onpath, onranks }: Props = $props();
  const { points, level } = $derived(progress);
  /** The level is about practice: beside the speed it would be one number too many. */
  const practised = $derived(here === "path" && points > 0);
</script>

<header>
  <p class="name">batt<span>u</span>ta</p>
  <nav aria-label="Sezioni">
    <button type="button" aria-current={here === "path" ? "page" : undefined} onclick={onpath}>Percorso</button>
    <button type="button" aria-current={here === "ranks" ? "page" : undefined} onclick={onranks}>Velocità</button>
  </nav>
  <div class="person">
    <p><b>Andrea</b>{#if practised}, {level.name}{#if level.number > 0}{" "}di livello {level.number}{/if}{/if}</p>
    {#if practised}<div class="bar" aria-hidden="true"><i style:transform="translateX({100 * level.share - 100}%)"></i></div>{/if}
  </div>
</header>

<style>
  header {
    position: relative;
    z-index: 3;
    display: flex;
    gap: 0 3rem;
    align-items: center;
    min-height: 4.5rem;
    padding: 0 var(--margin);
  }

  .name {
    font-size: 2rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1;
  }

  /* The ball rests on the u. */
  .name span {
    position: relative;
  }

  .name span::before {
    position: absolute;
    bottom: 0.67em;
    left: calc(50% - 0.18em);
    width: 0.36em;
    height: 0.36em;
    border-radius: 50%;
    background: var(--you);
    content: "";
  }

  nav {
    display: flex;
    gap: 2rem;
  }

  nav button {
    padding: 0.375rem 0;
  }

  nav button:hover {
    text-decoration: underline 2px;
    text-underline-offset: 0.3em;
  }

  nav button[aria-current] {
    font-weight: 800;
  }

  .person {
    margin-left: auto;
    line-height: 1.2;
  }

  .person b {
    font-weight: 700;
  }

  .bar {
    --thick: 0.625rem;

    margin: 0.375rem 2px 0;
  }

  @media (max-width: 560px) {
    header {
      flex-wrap: wrap;
      gap: 0 1.25rem;
      padding-top: 0.875rem;
    }

    .name {
      font-size: 1.5rem;
    }

    nav {
      gap: 1rem;
    }

    .person {
      width: 100%;
      margin-bottom: 1rem;
      font-size: 1.0625rem;
    }
  }
</style>
