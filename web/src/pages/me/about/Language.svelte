<script lang="ts">
  import { m } from "../../../paraglide/messages";
  import Columns from "../Columns.svelte";
  import type { Known } from "../language";
  import { count, keyName, list } from "../say";

  const { known }: { known: Known } = $props();
</script>

<Columns
  tall
  most={100}
  label={m.me_language_drawn()}
  items={known.hundreds.map((words, index) => ({
    key: index,
    value: words,
    number: count(words),
  }))}
  ends={[m.me_language_most(), m.me_language_least()]}
/>
{#if known.missing.length > 0}
  <p>
    {m.me_language_missing({ words: list(known.missing) })}
    {#if known.next}
      {m.me_language_next({ keys: list(known.next.keys.map(keyName)), count: known.next.words })}
    {/if}
  </p>
{/if}
