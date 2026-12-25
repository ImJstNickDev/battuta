<script lang="ts">
  import { isBlank } from "../../../engine/typing";
  import { handOn } from "../../../learn/measure";
  import type { Layout } from "../../../learn/types";
  import Rows from "../../../look/Rows.svelte";
  import { type MistakeKind, type Mistakes, touching } from "../../../metrics/totals";
  import type { Run } from "../../../model";
  import { m } from "../../../paraglide/messages";
  import { examplesIn } from "../readings.svelte";
  import { count, list, seconds } from "../say";
  import type { Example } from "../slips";
  import { take } from "../take";

  interface Props {
    mistakes: Mistakes;
    runs: readonly Run[];
    layout: Layout;
  }

  const { mistakes, runs, layout }: Props = $props();

  let examples = $state.raw<readonly Example[]>([]);
  $effect(() =>
    take(examplesIn(runs), (found) => {
      examples = found;
    }),
  );

  const KINDS: Readonly<Record<MistakeKind, readonly [name: () => string, more: () => string]>> = {
    neighbour: [m.me_slip_near, m.me_slip_near_more],
    key: [m.me_slip_other, m.me_slip_other_more],
    skipped: [m.me_slip_missed, m.me_slip_missed_more],
    added: [m.me_slip_extra, m.me_slip_extra_more],
    doubled: [m.me_slip_double, m.me_slip_double_more],
    swapped: [m.me_slip_swapped, m.me_slip_swapped_more],
    capital: [m.me_slip_capital, m.me_slip_capital_more],
  };

  const SOME = 3;
  const hand = $derived(handOn(layout));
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
    {@const [name, more] = KINDS[kind]}
    {@const some = latest(kind)}
    <h2>{name()}</h2>
    <span class="beam" aria-hidden="true" style:--share={times / (mistakes.kinds[0]?.times ?? 1)}
    ></span>
    <p>{m.me_slip_times({ count: times, times: count(times) })} {more()}</p>
    {#if some.length > 0}
      <p class="yours">
        {#each some as { run, wanted, typed } (typed + wanted)}
          <a href="/me/{run}">{m.me_slip_example({ typed, wanted })}</a>{" "}
        {/each}
      </p>
    {/if}
  {/snippet}
</Rows>

{#if swaps.length > 0 || mistakes.noticed}
  <section>
    {#if swaps.length > 0}
      <p>
        {m.me_slip_swaps({
          swaps: list(
            swaps.map(({ wanted, typed, times }) =>
              m.me_slip_swap({ wanted, typed, times: count(times) }),
            ),
          ),
        })}
      </p>
    {/if}
    {#if mistakes.noticed}
      {@const { presses, ms } = mistakes.noticed}
      <p>
        {count(presses, 1) === "0"
          ? m.me_slip_noticed_soon({ time: seconds(ms) })
          : m.me_slip_noticed({ presses: count(presses, 1), time: seconds(ms) })}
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

  section {
    display: grid;
    gap: 0.5rem;
  }
</style>
