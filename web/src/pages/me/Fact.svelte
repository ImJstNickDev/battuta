<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    /** The number, large. */
    title: string;
    more?: string;
    /** What opens, and the word that opens it. */
    href: string;
    link: string;
    /** Its drawing, once there is something to draw. */
    children?: Snippet | undefined;
  }

  const { title, more, href, link, children }: Props = $props();
</script>

<section>
  <div>
    <h2>{title}</h2>
    {#if more}<p>{more}</p>{/if}
    <a {href}>{link}</a>
  </div>
  {#if children}<div class="drawn">{@render children()}</div>{/if}
</section>

<style>
  section {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 5fr) minmax(0, 8fr);
    gap: 1rem 3rem;
    align-items: center;
  }

  h2 {
    font-size: max(2rem, calc(54 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1;
    text-wrap: balance;
  }

  p {
    margin: 0.375rem 0 0.125rem;
  }

  h2 + a {
    display: inline-block;
    margin-top: 0.375rem;
  }

  /* All of it opens the same page. */
  a::after {
    position: absolute;
    inset: -0.75rem 0;
    content: "";
  }

  @media (max-width: 860px) {
    section {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
