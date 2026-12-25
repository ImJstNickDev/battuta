<script lang="ts">
  import { setup } from "../../api/client";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import Closed from "./Closed.svelte";
  import Command from "./Command.svelte";
  import Newcomer from "./Newcomer.svelte";

  // Not followed: it changes when the last step is done, and the next page is on its way.
  const owned = app.info?.setup === false;
  /** A long log forgets its beginning. */
  let gone = $state(false);
</script>

{#snippet where()}
  {#key gone}
    <Command text={gone ? "docker compose exec battuta /battuta setup-token" : "docker compose logs battuta"} />
  {/key}
  <p>
    <TextButton label={gone ? m.account_token_back() : m.account_token_gone()} onpress={() => (gone = !gone)} />
  </p>
{/snippet}

{#if owned}
  <Closed title={m.account_owned()} lead={m.account_owned_more()} />
{:else}
  <Newcomer
    tab={m.account_setup_name()}
    questions={["token", "name", "password", "language"]}
    title={m.account_setup()}
    lead={gone ? m.account_setup_again() : m.account_setup_more()}
    told={where}
    create={setup}
  />
{/if}
