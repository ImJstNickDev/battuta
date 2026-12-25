<script lang="ts">
  import { go } from "../../app/router.svelte";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import Climb, { inside } from "./Climb.svelte";

  const { title, lead }: { title: string; lead: string } = $props();

  const signed = $derived(app.info?.me != null);
  const word = $derived(signed ? m.path_name() : m.account_in());
</script>

<!-- There is nothing to do here: the way out is the one step of the page. -->
<Climb
  {title}
  name={title}
  {lead}
  steps={inside()}
  here={0}
  need={210}
  label={signed ? m.app_home() : m.account_to_login()}
  onsubmit={() => go(signed ? "/" : "/login", true)}
>
  <h2 style:--letters={word.length}><Upright text={word} /></h2>
</Climb>
