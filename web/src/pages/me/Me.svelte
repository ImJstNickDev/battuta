<script lang="ts">
  import Header from "../../app/Header.svelte";
  import type { PageProps } from "../../app/routes";
  import { m } from "../../paraglide/messages";

  const { params }: PageProps = $props();
</script>

<main class="battuta sky">
  <Header here="me" />
  <h1>{m.me_name()}</h1>
  <p>{JSON.stringify(params)}</p>
</main>
