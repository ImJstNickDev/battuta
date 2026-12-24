<script lang="ts">
  interface Props {
    here: "path" | "ranks";
    onpath: () => void;
    onranks: () => void;
  }

  const { here, onpath, onranks }: Props = $props();
</script>

<header>
  <p class="name">batt<span>u</span>ta</p>
  <nav aria-label="Sezioni">
    <button type="button" aria-current={here === "path" ? "page" : undefined} onclick={onpath}>Percorso</button>
    <button type="button" aria-current={here === "ranks" ? "page" : undefined} onclick={onranks}>Gradi</button>
  </nav>
  <p class="person">Marta</p>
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
    bottom: 0.62em;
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
    padding: 0.375rem 0 0.25rem;
    border-bottom: 5px solid transparent;
  }

  nav button:hover {
    border-color: var(--later);
  }

  nav button[aria-current] {
    border-color: var(--you);
    font-weight: 700;
  }

  .person {
    margin-left: auto;
  }

  @media (max-width: 560px) {
    header {
      gap: 0 1.25rem;
    }

    .name {
      font-size: 1.5rem;
    }

    nav {
      gap: 1rem;
    }

    .person {
      display: none;
    }
  }
</style>
