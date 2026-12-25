<script lang="ts">
  import type { Snippet } from "svelte";
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";

  interface Props {
    /** The server has not answered: `onretry` asks again. */
    away?: boolean;
    onretry?: () => void;
    children: Snippet;
  }

  const { away = false, onretry = () => {}, children }: Props = $props();
</script>

<!-- What is between people needs an account, and the server. -->
{#if !app.info?.me && !away}
  <Page ground="pink" here="rivals" title={m.rivals_guest_title()} lead={m.rivals_guest_more()}>
    <SpaceBar alone label={m.rivals_back_space()} onpress={() => go("/rivals")} />
    <TextButton label={m.rivals_guest_login()} href="/login" />
  </Page>
{:else if away}
  <Page ground="pink" here="rivals" title={m.rivals_offline()} lead={m.rivals_offline_more()}>
    <SpaceBar alone label={m.rivals_retry()} onpress={onretry} />
    <TextButton label={m.rivals_back()} href="/rivals" />
  </Page>
{:else}{@render children()}{/if}
