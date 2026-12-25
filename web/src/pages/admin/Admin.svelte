<script lang="ts">
  import type { PageProps } from "../../app/routes";
  import Backups from "./Backups.svelte";
  import Installation from "./Installation.svelte";
  import Invites from "./Invites.svelte";
  import Log from "./Log.svelte";
  import People from "./People.svelte";
  import Sentences from "./Sentences.svelte";

  const { params }: PageProps = $props();

  const PAGES = {
    people: People,
    sentences: Sentences,
    installation: Installation,
    backups: Backups,
    log: Log,
  };
  // An address written wrongly shows the first page: the names of the others are at its top.
  const Part = $derived(PAGES[params["part"] as keyof typeof PAGES] ?? Invites);
</script>

<Part />
