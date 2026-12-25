<script lang="ts">
  import { m } from "../paraglide/messages";
  import { app } from "../state/app.svelte";

  interface Props {
    /** The section that is open. */
    here?: string;
  }

  const { here = "" }: Props = $props();

  const SECTIONS = [
    { id: "path", href: "/", name: m.path_name },
    { id: "ranks", href: "/ranks", name: m.ranks_name },
    { id: "rivals", href: "/rivals", name: m.rivals_name },
    { id: "free", href: "/free", name: m.free_name },
    { id: "shop", href: "/shop", name: m.shop_name },
  ] as const;
</script>

<header>
  <p class="name">batt<span>u</span>ta</p>
  <nav aria-label={m.app_sections()}>
    {#each SECTIONS as { id, href, name } (id)}
      <a {href} aria-current={here === id ? "page" : undefined}>{name()}</a>
    {/each}
  </nav>
  <a class="person" href="/me">{app.info?.me?.name ?? m.me_name()}</a>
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

  a {
    padding: 0.375rem 0;
    color: inherit;
    text-decoration: none;
  }

  a:hover {
    text-decoration: underline 2px;
    text-underline-offset: 0.3em;
  }

  a[aria-current] {
    font-weight: 800;
  }

  .person {
    margin-left: auto;
    font-weight: 700;
  }
</style>
