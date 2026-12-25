<script lang="ts">
  import { toTitle } from "../../look/focus";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import TextButton from "../../look/TextButton.svelte";

  const road = $derived(app.settings.path === "road");

  function change(): void {
    app.set("path", road ? "steps" : "road");
    // The space bar begins the stop again, and does not press this word.
    toTitle();
  }
</script>

<!-- From the steps to the road, and back. -->
<TextButton
  label={road ? m.path_as_steps() : m.path_as_road()}
  onpress={change}
/>
