<script lang="ts">
  import type { PageProps } from "../../app/routes";
  import { ITEMS } from "../../game/shop";
  import Name from "../../look/Name.svelte";
  import { titleOf } from "../../look/titles";
  import { bring } from "../../look/typefaces";

  /** Only in development: every typeface on a line to type, every plate behind a name, every title. */
  const looksFor = (slot: string) => ITEMS.filter((item) => item.slot === slot).map(({ id }) => id);
  const typefaces = ["plain", ...looksFor("typeface")];
  const plates = ["plain", ...looksFor("plate")];
  const titles = looksFor("title");
  const balls = looksFor("ball");

  const GROUNDS = ["sky", "pink", "mint", "lilac", "lime", "sun"];
  const groundOf = (index: number) => GROUNDS[index % GROUNDS.length];
  const NAMES = ["Massimiliano Ferdinando", "Zoé", "Guglielmo98", "nonna_pina", "WWWWWWWWWWWWWWWWWWWWWWWW"];

  // Every page takes them, but this one has nothing to choose.
  const { params: _ }: PageProps = $props();

  /** Anything can be tried here. */
  let sample = $state("Il gatto di Zoè è già qui, perché?");
</script>

<main>
  <label class="battuta mint">A text to try <input bind:value={sample} /></label>
  {#each typefaces as id, index (id)}
    {#await bring(id) then titlesIn}
      <section class="battuta {groundOf(index)}" style:font-family='"{id}", "Atkinson Next", sans-serif'>
        <h1 style:font-family={titlesIn || '"Atkinson Next"'}>Batti cinque! {id.split(".").at(-1)}</h1>
        <div class="line"><span>{sample.slice(0, 16)}</span><b>{sample.slice(16, 17)}</b>{sample.slice(17)}</div>
        <p>L’Ofelia: 1lI| O0 8B rn m “È così!” ÀÈÌÒÙ</p>
        <p>{"if (a[0] != 'x') { s += `${i}~`; } // <b> @ # & *"}</p>
      </section>
    {/await}
  {/each}
  <div class="names">
    {#each GROUNDS as ground, row (ground)}
      <section class="battuta {ground}">
        {#each plates as plate, index (plate)}
          <Name
            name={NAMES[(row + index) % NAMES.length] ?? ""}
            title={titles[(row * plates.length + index) % titles.length] ?? ""}
            ball={balls[(row + index) % balls.length] ?? ""}
            {plate}>{40 + 7 * index}</Name
          >
        {/each}
      </section>
      <section class="battuta {ground}">
        {#each plates as plate, index (plate)}
          <Name name={NAMES[index % 4] ?? ""} title={titles[index] ?? ""} {plate} me ball={index === 0 ? "plain" : (balls[index + row] ?? "")}
            >{40 + 7 * index}</Name
          >
        {/each}
      </section>
    {/each}
  </div>
  <section class="battuta mint">
    {#each titles as id (id)}<p>{titleOf(id)}</p>{/each}
  </section>
</main>

<style>
  section {
    --type: max(1.75rem, calc(54 * var(--d)));

    padding: 1rem var(--margin);
  }

  label {
    display: block;
    padding: 1rem var(--margin);
  }

  input {
    font: inherit;
  }

  h1 {
    font-size: max(2.25rem, calc(68 * var(--d)));
  }

  .line,
  .line ~ p {
    font-size: var(--type);
    font-kerning: none;
    font-variant-ligatures: none;
    line-height: 1.9;
    white-space: pre-wrap;
  }

  .line {
    margin: 0.5rem calc(-1 * var(--margin));
    padding-left: var(--margin);
    background: linear-gradient(90deg, var(--done) var(--margin), var(--strike) 0);
    color: var(--on-strike);
  }

  .line span {
    display: inline-block;
    background: var(--done);
    color: var(--on-done);
  }

  .line b {
    color: var(--you-on-strike);
    font-weight: inherit;
  }

  .names {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(24rem, 100%), 1fr));
  }

  .names section {
    display: grid;
    gap: 0.5rem;
    align-content: start;
    padding-left: 2.5rem;
  }
</style>
