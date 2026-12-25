<script lang="ts">
  import params from "../../../../../shared/params.json" with { type: "json" };
  import { addDays } from "../../../game/calendar";
  import { isLeft, turnOf } from "../../../learn/turns";
  import type { Layout } from "../../../learn/types";
  import TextButton from "../../../look/TextButton.svelte";
  import { type Comparison, comparisonOf } from "../../../metrics/compare";
  import { m } from "../../../paraglide/messages";
  import { app } from "../../../state/app.svelte";
  import { handNow, numbersIn } from "../../../state/numbers";
  import { change } from "../say";
  import { take } from "../take";

  const { language, layout }: { language: string; layout: Layout } = $props();

  const { days, turns } = params.compare;

  let found = $state.raw<Comparison>();
  const runs = $derived.by(() => {
    const since = addDays(app.today, -days * turns);
    return app.runs.filter(
      (run) => run.language === language && run.layout === layout.id && run.day >= since,
    );
  });
  $effect(() =>
    take(numbersIn(runs), (numbers) => {
      found = comparisonOf(numbers, handNow(layout), turnOf, isLeft);
    }),
  );
</script>

{#if found}
  {@const { missing, works, trained, left } = found}
  <section>
    <h2>
      {missing > 0 ? m.me_compare() : works ? m.me_compare_works() : m.me_compare_same()}
    </h2>
    <p>{m.me_compare_how()}</p>
    <p>
      {missing > 0
        ? m.me_compare_missing({ count: missing })
        : m.me_compare_told({ trained: change(trained), left: change(left) })}
    </p>
    <p><TextButton label={m.me_compare_change()} href="/settings/play" /></p>
  </section>
{/if}

<style>
  section {
    display: grid;
    gap: 0.5rem;
  }
</style>
