<script lang="ts">
  const SECTIONS = ["Oggi", "Prove", "Testi tuoi", "Codice", "Giochi", "Progressi"];
  /** What a phone can show: the rest needs a keyboard. */
  const READABLE = ["Oggi", "Progressi"];
</script>

<header>
  <!-- A word being typed, with the caret under its last letter. -->
  <p class="name">battuta</p>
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
    position: relative;
    font-size: 1.5rem;
    font-weight: 700;
    line-height: 1;
  }

  .name::after {
    position: absolute;
    inset: auto -0.1em -0.46em -100vw;
    height: 0.5em;
    border: solid var(--ink);
    border-width: 0 3px 4px 0;
    border-bottom-right-radius: 6px;
    content: "";
  }

  ul {
    display: flex;
    gap: 1.75rem;
  }

  a {
    display: block;
    /* Its line is level with the one below the name. */
    padding: 0.125rem 0 0.1875rem;
    border-bottom: 4px solid transparent;
    color: inherit;
    text-decoration: none;
  }

  a:hover {
    border-color: var(--rest);
  }

  a[aria-current] {
    border-color: var(--ink);
  }

  .person {
    margin-left: auto;
  }

  @media (max-width: 780px) {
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
