<script lang="ts">
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import TextButton from "../../look/TextButton.svelte";

  const road = $derived(app.settings.path === "road");
</script>

<!-- From the steps to the road, and back. -->
<TextButton
  label={road ? m.path_as_steps() : m.path_as_road()}
  onpress={() => app.set("path", road ? "steps" : "road")}
/>
