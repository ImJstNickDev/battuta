<script lang="ts">
  import "../look/base.css";
  import "../look/theme.css";
  import { m } from "../paraglide/messages";
  import { app } from "../state/app.svelte";
  import { follow, here } from "./router.svelte";

  const place = $derived(here());

  $effect(follow);
  $effect(() => void app.open());
  $effect(() => {
    const { theme } = app.settings;
    document.documentElement.style.colorScheme = theme === "auto" ? "" : theme;
  });
</script>

{#snippet wrong(title: string, more: string)}
  <main class="battuta sky wrong">
    <h1>{title}</h1>
    <p>{more}</p>
    <p><a href="/">{m.app_home()}</a></p>
  </main>
{/snippet}

{#if app.ready}
  {#if place.load}
    {#await place.load() then { default: Page }}
      {#key place.path}<Page params={place.params} />{/key}
    {:catch}
      {@render wrong(m.app_failed(), m.app_failed_more())}
    {/await}
  {:else}
    {@render wrong(m.app_lost(), m.app_lost_more())}
  {/if}
{/if}

<style>
  .wrong {
    display: grid;
    gap: 1.25rem;
    align-content: center;
    min-height: var(--height);
    padding: 0 var(--margin);
  }

  .wrong h1 {
    font-size: max(2.25rem, calc(68 * var(--d)));
  }

  .wrong a {
    color: inherit;
  }
</style>
