<script lang="ts" module>
  export type Ground = "sky" | "pink" | "mint" | "lilac" | "lime" | "sun";
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import Header, { type Section } from "./Header.svelte";

  interface Props {
    ground: Ground;
    /** The section that is open. */
    here?: Section;
    /** It says something: "31 words a minute", not "Statistics". */
    title: string;
    /** For the tab of the browser, when the title alone does not say where you are. */
    name?: string;
    /** Two sentences at most. */
    lead?: string;
    /** In place of the sections, while there is still nowhere to go. */
    aside?: Snippet;
    /** What has to stand with the title, below the lead. */
    told?: Snippet;
    /**
     * For steps and other drawings: the content fills the window, and the title lies over it. `wide`
     * is for a drawing that leaves room for the title only in a wide window.
     */
    over?: boolean | "wide";
    children?: Snippet;
  }

  const {
    ground,
    here,
    title,
    name = title,
    lead,
    aside,
    told,
    over = false,
    children,
  }: Props = $props();
</script>

<svelte:head><title>{name} - Battuta</title></svelte:head>

<div class="battuta page {ground}" class:over class:wide={over === "wide"}>
  <Header {here} {aside} />
  <main>
    <div class="told">
      <h1>{title}</h1>
      {#if lead}<p>{lead}</p>{/if}
      {@render told?.()}
    </div>
    {#if children}<div class="content">{@render children()}</div>{/if}
  </main>
</div>

<style>
  .page {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    grid-template-columns: minmax(0, 1fr);
    min-height: var(--height);
  }

  main {
    min-width: 0;
  }

  .told {
    margin: calc(12 * var(--d)) var(--margin) 0;
  }

  h1 {
    /* A long word, such as Amministrazione, stays whole on a phone. */
    font-size: max(2.25rem, min(calc(68 * var(--d)), 11vw));
    overflow-wrap: break-word;
    text-wrap: balance;
  }

  .told > :global(:is(p, [aria-live])) {
    max-width: max(46rem, calc(780 * var(--d)));
    margin-top: calc(10 * var(--d));
    font-size: max(1.125rem, calc(23 * var(--d)));
  }

  /* Space separates what a page is made of, not lines or boxes. */
  .content {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 2.5rem;
    min-width: 0;
    padding: max(1.5rem, calc(36 * var(--d))) var(--margin) 4rem;
  }

  .over main {
    display: grid;
    grid-template-rows: minmax(26rem, 1fr);
    grid-template-columns: minmax(0, 1fr);
  }

  .over .told {
    z-index: 1;
    grid-area: 1 / 1;
    align-self: start;
    width: fit-content;
    max-width: min(max(46rem, calc(780 * var(--d))), 100% - 2 * var(--margin));
  }

  /* Shorter lines, all of the same length, stay further from the drawing. */
  .over .told > :global(:is(p, [aria-live])) {
    max-width: max(34rem, calc(700 * var(--d)));
    text-wrap: balance;
  }

  .over .content {
    grid-area: 1 / 1;
    padding: 0;
  }

  /* Safari does not stretch it by itself, and steps without a height are not seen. */
  .over .content > :global(*) {
    height: 100%;
  }

  /* No room for the title beside the drawing. */
  @media (max-width: 640px), (max-height: 540px) {
    .over main {
      grid-template-rows: auto 1fr;
    }

    .over .content {
      grid-row: 2;
      min-height: 22rem;
    }
  }

  @media (max-width: 1119px) {
    .wide main {
      grid-template-rows: auto 1fr;
    }

    .wide .content {
      grid-row: 2;
    }
  }
</style>
