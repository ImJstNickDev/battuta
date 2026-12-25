<script lang="ts">
  import { go } from "../../../app/router.svelte";
  import Rows from "../../../look/Rows.svelte";
  import SpaceBar from "../../../look/SpaceBar.svelte";
  import TextButton from "../../../look/TextButton.svelte";
  import { m } from "../../../paraglide/messages";
  import { hands } from "../../path/hands.svelte";
  import type { Keys } from "../facts";
  import { trainingOf } from "../places";
  import { count, list } from "../say";

  const { keys, language }: { keys: Keys; language: string } = $props();

  const slow = $derived(keys.times.pairs.filter(({ pair }) => keys.slow.includes(pair)));
  const worst = $derived(keys.slow.slice(0, 3));
  const most = $derived(Math.max(1, ...slow.map(({ times }) => times)));
  /** Pairs met too few times, out of 100 letters. */
  const rare = $derived(Math.round(100 * (1 - keys.times.measured)));
</script>

{#if worst.length > 0}
  {#if hands.typing}<div>
    <SpaceBar
      alone
      label={m.me_pairs_train({ pairs: list(worst) })}
      onpress={() => go(trainingOf(language, worst))}
    />
  </div>{:else}<p>{m.path_touch()}</p>{/if}
  <Rows label={m.me_pairs()} items={slow} key={({ pair }) => pair}>
    {#snippet row({ pair, times, presses })}
      <b class="pair">{pair}</b>
      <span class="beam" aria-hidden="true" style:--most={most}>
        <i style:--share={1}></i><i class="more" style:--share={times - 1}></i>
      </span>
      <span>
        {m.me_pairs_times({ times: count(times, 1) })}
        {m.me_pairs_seen({ count: presses, times: count(presses) })}
      </span>
    {/snippet}
    {#snippet action({ pair })}
      {#if hands.typing}
        <TextButton label={m.me_train()} about={pair} href={trainingOf(language, [pair])} />
      {/if}
    {/snippet}
  </Rows>
{/if}
{#if rare > 0}<p>{m.me_pairs_rare({ count: rare })}</p>{/if}

<style>
  .beam {
    display: flex;
    gap: 4px;
    height: 1.5rem;
    max-width: 32rem;
    margin: 0.375rem 0 0.375rem 0.625rem;
  }

  /* What it takes as a rule, and what this pair takes more. */
  i {
    width: calc(100% * var(--share) / var(--most));
    background: var(--done);
    transform: skewX(var(--lean));
  }

  .more {
    background: var(--later);
  }
</style>
