<script lang="ts">
  import type { Snippet } from "svelte";
  import Out from "../../app/Out.svelte";
  import { go } from "../../app/router.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import Login from "../account/Login.svelte";

  interface Props {
    /** The server has not answered: `onretry` asks again. */
    away?: boolean;
    onretry?: () => void;
    children: Snippet;
  }

  const { away = false, onretry = () => {}, children }: Props = $props();

  /** Whoever signs in finds the page of the link they have followed: the address stays. */
  let entering = $state(false);
</script>

<!-- What is between people needs an account, and the server. -->
{#if !app.info?.me && entering}
  <Login />
{:else if !app.info?.me && !away}
  <Out ground="pink" here="rivals" title={m.rivals_guest_title()} lead={m.rivals_guest_more()} name={m.rivals_name()} label={m.rivals_back_space()} onpress={() => go("/rivals")}>
    {#snippet told()}<p><TextButton label={m.rivals_guest_login()} onpress={() => (entering = true)} /></p>{/snippet}
  </Out>
{:else if away}
  <Out ground="pink" here="rivals" title={m.rivals_offline()} lead={m.rivals_offline_more()} name={m.app_retry()} label={m.rivals_retry()} onpress={onretry}>
    {#snippet told()}<p><TextButton label={m.rivals_back()} href="/rivals" /></p>{/snippet}
  </Out>
{:else}{@render children()}{/if}
