<script lang="ts">
  import { join } from "../../api/client";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import Link from "./Link.svelte";
  import Newcomer from "./Newcomer.svelte";

  const me = app.info?.me;
</script>

{#snippet told()}
  {#if me}
    <p>
      {m.account_join_other({ name: me.name })}
      <TextButton label={m.lesson_to_path()} href="/" />
    </p>
  {/if}
{/snippet}

<Link kind="invite">
  {#snippet open(secret, by)}
    <Newcomer
      tab={m.account_join_name()}
      questions={["name", "password"]}
      title={by ? m.account_join_by({ name: by }) : m.account_join()}
      lead={m.account_join_more({ host: location.host })}
      {told}
      {secret}
      create={join}
    />
  {/snippet}
</Link>
