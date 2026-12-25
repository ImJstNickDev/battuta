<script lang="ts">
  import { go } from "../../../app/router.svelte";
  import Rows from "../../../look/Rows.svelte";
  import SpaceBar from "../../../look/SpaceBar.svelte";
  import TextButton from "../../../look/TextButton.svelte";
  import { m } from "../../../paraglide/messages";
  import { keyboard } from "../../../look/keyboard.svelte";
  import type { Slowness } from "../../../metrics/times";
  import { NAMES } from "../heads";
  import { trainingOf } from "../places";
  import { count, list, longDay } from "../say";

  interface Props {
    what: "pairs" | "words";
    /** The worst first. */
    slow: readonly (Slowness & { readonly name: string })[];
    language: string;
    /** The day when what has no exercises now may have them again. Nothing: all of it has them. */
    left?: ((name: string) => string | undefined) | undefined;
  }

  const { what, slow, language, left = () => undefined }: Props = $props();

  const worst = $derived(slow.map(({ name }) => name).filter((name) => !left(name)).slice(0, 3));
  const most = $derived(Math.max(1, ...slow.map(({ times }) => times)));
</script>

{#if slow.length > 0}
  {#if worst.length === 0}<!-- Nothing to train for now. -->
  {:else if keyboard.here}<div>
    <SpaceBar
      alone
      label={m.me_pairs_train({ pairs: list(worst) })}
      onpress={() => go(trainingOf(language, worst, what))}
    />
  </div>{:else}<p>{m.path_touch()}</p>{/if}
  <Rows label={NAMES[what]()} items={slow} key={({ name }) => name}>
    {#snippet row({ name, times, presses })}
      {@const until = left(name)}
      <b>{name}</b>
      <span class="beam" aria-hidden="true" style:--most={most}>
        <i style:--share={1}></i><i class="more" style:--share={times - 1}></i>
      </span>
      <span>
        {m.me_pairs_times({ times: count(times, 1) })}
        {m.me_seen_right({ count: presses, times: count(presses) })}
      </span>
      {#if until}<span class="until">{m.me_pairs_left({ day: longDay(until) })}</span>{/if}
    {/snippet}
    {#snippet action({ name })}
      {#if keyboard.here && !left(name)}
        <TextButton label={m.me_train()} about={name} href={trainingOf(language, [name], what)} />
      {/if}
    {/snippet}
  </Rows>
{/if}

<style>
  .until {
    display: block;
  }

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
