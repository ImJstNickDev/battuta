<script lang="ts">
  import Rows from "../../../look/Rows.svelte";
  import { type KeyNumbers, type Special, SPECIALS } from "../../../metrics/totals";
  import { m } from "../../../paraglide/messages";
  import { SAME } from "../heads";
  import { count } from "../say";

  const { specials }: { specials: Partial<Record<Special, KeyNumbers>> } = $props();

  const KINDS: Readonly<Record<Special | "letter", () => string>> = {
    letter: m.me_sign_letter,
    accents: m.me_sign_accents,
    shift: m.me_sign_shift,
    digits: m.me_sign_digits,
    marks: m.me_sign_marks,
    altGr: m.me_sign_alt_gr,
    dead: m.me_sign_dead,
  };
  /** Not every keyboard has the others, and nobody misses them. */
  const ALWAYS = new Set<Special>(["shift", "digits", "marks"]);
  const NOTHING: KeyNumbers = { strikes: 0, slips: 0, timed: 0, certain: false };

  const rows = $derived(SPECIALS.filter((kind) => specials[kind] || ALWAYS.has(kind)));
  const most = $derived(Math.max(1, ...rows.map((kind) => specials[kind]?.times ?? 0)));
</script>

{#snippet beam(times: number)}
  <span class="beam" aria-hidden="true" style:--share={times / most}></span>
{/snippet}

<!-- The first beam is the one to compare the others with. -->
<Rows label={m.me_signs()} items={["letter" as const, ...rows]} key={(kind) => kind}>
  {#snippet row(kind)}
    {@const { strikes, slips, times, certain } =
      (kind === "letter" ? undefined : specials[kind]) ?? NOTHING}
    <h2>{KINDS[kind]()}</h2>
    {#if kind === "letter"}
      {@render beam(1)}
    {:else if times !== undefined}
      {@render beam(times)}
      <p>
        {times > SAME ? m.me_sign_times({ times: count(times, 1) }) : m.me_sign_same()}
        {#if certain}
          {m.me_sign_right({ right: Math.floor((100 * (strikes - slips)) / strikes) })}
        {/if}
      </p>
    {:else}
      <p>
        {strikes > 0
          ? m.me_sign_early({ count: strikes, times: count(strikes) })
          : m.me_sign_none()}
      </p>
    {/if}
  {/snippet}
</Rows>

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
</style>
