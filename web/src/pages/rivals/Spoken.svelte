<script lang="ts">
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { ourName } from "../account/languages";

  const { language }: { language: string } = $props();
</script>

<!-- Whoever is learning another language hears it before the first letter. -->
{#if language !== app.settings.language}<p>{m.rivals_language({ language: ourName(language) })}</p>{/if}
