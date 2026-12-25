<script lang="ts">
  import type { Attempt } from "./attempt.svelte";

  const { attempt }: { attempt: Attempt | undefined } = $props();
</script>

<!-- What went wrong. The seconds to wait are counted on the screen, and not aloud. -->
<div class="unseen" aria-live="assertive" aria-atomic="true">{attempt?.said}</div>
{#if attempt?.shown}<p aria-hidden="true">{attempt.shown}</p>{/if}

<style>
  p {
    font-weight: 700;
  }
</style>
