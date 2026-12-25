<script lang="ts">
  import type { Layout } from "../../../learn/types";
  import TextButton from "../../../look/TextButton.svelte";
  import type { Comparison } from "../../../metrics/compare";
  import { m } from "../../../paraglide/messages";
  import { comparisonOn } from "../compare";
  import { change } from "../say";
  import { take } from "../take";

  const { layout }: { layout: Layout } = $props();

  let found = $state.raw<Comparison>();
  $effect(() => {
    const leaving = new AbortController();
    const forget = take(comparisonOn(layout, leaving.signal), (comparison) => {
      found = comparison;
    });
    return () => {
      leaving.abort();
      forget();
    };
  });
</script>

<p>
  {found
    ? m.me_compare_told({ trained: change(found.trained), left: change(found.left) })
    : m.me_compare_how()}
  <TextButton label={m.me_compare_change()} href="/settings/play#compare" />
</p>
