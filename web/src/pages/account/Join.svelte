<script lang="ts">
  import type { PageProps } from "../../app/routes";
  import { m } from "../../paraglide/messages";

  const { params }: PageProps = $props();
</script>

<main class="battuta sky">
  <h1>{m.account_name()}</h1>
  <p>{JSON.stringify(params)}</p>
</main>
