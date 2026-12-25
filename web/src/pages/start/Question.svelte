<script lang="ts">
  import { onMount, type Snippet, untrack } from "svelte";
  import Page from "../../app/Page.svelte";
  import { toTitle } from "../../look/focus";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { getLocale, locales } from "../../paraglide/runtime";
  import { ownName } from "../account/languages";

  interface Props {
    title: string;
    lead?: string;
    /** Something went differently from what was asked. */
    note?: string;
    /** Below the words. */
    more?: Snippet;
    /** The content fills the window, and the words lie over it. */
    over?: boolean;
    children: Snippet;
  }

  const { title, lead = "", note = "", more, over = true, children }: Props = $props();

  // Who listens hears the question, and the space bar has nothing else to press.
  onMount(toTitle);
  const first = untrack(() => title);

  const me = $derived(app.info?.me);
  const others = locales.filter((locale) => locale !== getLocale());
</script>

<!-- One question, as large as it can be. The language of the words on the page is another thing. -->
<Page {over} ground="sky" name={m.start_name()} {title} {lead} {aside} {told}>
  {@render children()}
</Page>

{#snippet aside()}
  {#if app.info && !me}
    <!-- On another computer, whoever has an account is new too. -->
    <TextButton label={m.settings_guest_login()} href="/login" />
  {:else if me && me.role !== "user"}
    <!-- Whoever installs it can invite the others first, or from a computer without a keyboard. -->
    <TextButton label={m.admin_name()} href="/admin" />
  {/if}
  {#each others as locale (locale)}
    <span lang={locale}><TextButton label={ownName(locale)} onpress={() => app.set("locale", locale)} /></span>
  {/each}
{/snippet}

{#snippet told()}
  <p class="note" role="status">{note}</p>
  <!-- The same page asks the next thing, and the title has the focus already. -->
  <p class="unseen" aria-live="polite">{title === first ? "" : title}</p>
  {@render more?.()}
{/snippet}

<style>
  .note {
    font-weight: 700;
  }

  /* It is there before it says something, or nobody would hear it. */
  .note:empty {
    position: absolute;
  }
</style>
