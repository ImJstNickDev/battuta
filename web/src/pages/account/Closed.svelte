<script lang="ts">
  import Out from "../../app/Out.svelte";
  import { go } from "../../app/router.svelte";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import Climb, { inside } from "./Climb.svelte";

  const { title, lead }: { title: string; lead: string } = $props();
</script>

{#if app.info?.me}
  <Out ground="lilac" {title} {lead} name={m.path_name()} label={m.app_home()} onpress={() => go("/", true)} />
{:else}
  <!-- There is nothing to do here: the way out is the one step of the page. -->
  <Climb
    {title}
    name={title}
    {lead}
    steps={inside()}
    here={0}
    need={210}
    label={m.account_to_login()}
    onsubmit={() => go("/login", true)}
  >
    <h2 style:--letters={m.account_in().length}><Upright text={m.account_in()} /></h2>
  </Climb>
{/if}
