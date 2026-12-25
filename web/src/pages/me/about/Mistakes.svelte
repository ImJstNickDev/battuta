<script lang="ts">
  import { isBlank } from "../../../engine/typing";
  import { handNow } from "../../../state/numbers";
  import type { Layout } from "../../../learn/types";
  import Rows from "../../../look/Rows.svelte";
  import { type Cost, type MistakeKind, type Mistakes, touching } from "../../../metrics/totals";
  import type { Run } from "../../../model";
  import { m } from "../../../paraglide/messages";
  import { examplesIn } from "../readings.svelte";
  import { count, list } from "../say";
  import type { Example } from "../slips";
  import { take } from "../take";

  interface Props {
    mistakes: Mistakes;
    cost: Cost | undefined;
    runs: readonly Run[];
    layout: Layout;
  }

  const { mistakes, cost, runs, layout }: Props = $props();

  let examples = $state.raw<readonly Example[]>([]);
  $effect(() =>
    take(examplesIn(runs), (found) => {
      examples = found;
    }),
  );

  const KINDS: Readonly<Record<MistakeKind, () => string>> = {
    neighbour: m.me_slip_near,
    key: m.me_slip_other,
    skipped: m.me_slip_missed,
    added: m.me_slip_extra,
    doubled: m.me_slip_double,
    swapped: m.me_slip_swapped,
    capital: m.me_slip_capital,
  };

  /** Of all the runs, not only of the latest: their results are enough. */
  const left = $derived(runs.reduce((sum, { score }) => sum + score.typed - score.kept, 0));
  const fixed = $derived(
    runs.reduce((sum, { score }) => sum + Math.max(0, score.kept - score.right), 0),
  );

  const SOME = 3;
  const hand = $derived(handNow(layout));
  const kindOf = ({ kind, letter, key }: Example): MistakeKind =>
    kind === "key" && touching(hand(letter), hand(key)) ? "neighbour" : kind;
  const own = $derived(Map.groupBy(examples, kindOf));
  const swaps = $derived(
    mistakes.swaps.filter(({ wanted, typed }) => !isBlank(wanted) && !isBlank(typed)).slice(0, SOME),
  );
  /** The same mistake in the same word is one example. */
  const latest = (kind: MistakeKind) =>
    [...new Map(own.get(kind)?.map((one) => [`${one.typed} ${one.wanted}`, one]))]
      .slice(0, SOME)
      .map(([, one]) => one);
</script>

<Rows label={m.me_mistakes()} items={mistakes.kinds} key={({ kind }) => kind}>
  {#snippet row({ kind, times })}
    {@const some = latest(kind)}
    <h2>{KINDS[kind]()}</h2>
    <span class="beam" aria-hidden="true" style:--share={times / (mistakes.kinds[0]?.times ?? 1)}
    ></span>
    <p>{m.me_slip_times({ count: times, times: count(times) })}</p>
    {#if some.length > 0}
      <p class="yours">
        {#each some as { run, wanted, typed } (typed + wanted)}
          <a href="/me/{run}">{m.me_slip_instead({ typed, wanted })}</a>{" "}
        {/each}
      </p>
    {/if}
  {/snippet}
</Rows>

{#if fixed + left > 0}
  <section>
    <p>
      {left > 0
        ? m.me_slip_fixed({ fixed: count(fixed), left: count(left) })
        : m.me_slip_fixed_all()}
    </p>
    {#if cost}
      <p>
        {m.me_slip_cost({
          seconds: Math.round(cost.ms / 100) / 10,
          letters: Math.round(10 * cost.letters) / 10,
        })}
      </p>
    {/if}
    {#if swaps.length > 0}
      <p>
        {m.me_slip_swaps({
          swaps: list(
            swaps.map((one) => `${m.me_slip_instead(one)} (${count(one.times)})`),
          ),
        })}
      </p>
    {/if}
    {#if mistakes.noticed}
      {@const presses = Math.round(10 * mistakes.noticed.presses) / 10}
      <p>
        {presses < 1
          ? m.me_slip_noticed_soon()
          : m.me_slip_noticed({ count: presses, presses: count(presses, 1) })}
      </p>
    {/if}
  </section>
{/if}

<style>
  .beam {
    display: block;
    width: calc((100% - 1rem) * var(--share));
    height: 1.25rem;
    margin: 0.375rem 0 0.375rem 0.5rem;
    background: var(--done);
    transform: skewX(var(--lean));
  }

  p {
    max-width: 44rem;
  }

  .yours {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.5rem;
  }

  a {
    align-content: center;
    min-width: var(--finger);
    min-height: var(--finger);
  }

  section {
    display: grid;
    gap: 0.5rem;
  }
</style>
