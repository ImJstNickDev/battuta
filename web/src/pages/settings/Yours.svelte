<script lang="ts">
  import TextButton from "../../look/TextButton.svelte";
  import Toggle from "../../look/Toggle.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import Account from "../account/Account.svelte";
  import Part from "../account/Part.svelte";
  import { keep } from "./keep";
  import Reminder from "./Reminder.svelte";

  const me = $derived(app.info?.me);
</script>

{#if !me}
  <p><TextButton label={m.settings_guest_login()} href="/login" /></p>
  <Part title={m.settings_guest_with()} help={m.settings_guest_with_more()} />
{:else}
  <Account>
    {#if app.info?.boards === false}<Part title={m.settings_boards()} help={m.settings_boards_off()} />
    {:else}
      <Toggle
        label={m.settings_boards()}
        help={m.settings_boards_help()}
        value={app.settings.boards}
        onchoose={keep("boards")}
      />
    {/if}
    <Toggle
      label={m.settings_duels()}
      help={m.settings_duels_help()}
      value={app.settings.duels}
      onchoose={keep("duels")}
    />
    <Reminder />
  </Account>
{/if}
