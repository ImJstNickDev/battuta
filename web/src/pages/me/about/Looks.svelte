<script lang="ts">
  import { inPercent } from "../../../app/numbers";
  import { type Look, shareOf } from "../../../learn/look";
  import { keyboard } from "../../../look/keyboard.svelte";
  import TextButton from "../../../look/TextButton.svelte";
  import { m } from "../../../paraglide/messages";
  import { agoDay } from "../say";

  /** Every time that somebody has tried without looking at the keys. */
  const { looks }: { looks: readonly Look[] } = $props();

  const covered = $derived(
    looks.flatMap((look) => {
      const share = shareOf(look);
      return share === undefined ? [] : [{ day: look.usual.day, share: inPercent(share) }];
    }),
  );
</script>

{#if covered.length > 0 || keyboard.here}
  {@const [first, last] = [covered[0], covered.at(-1)]}
  <section>
    <h2>{last ? m.me_covered({ share: last.share }) : m.me_covered_none()}</h2>
    {#if last}
      <p>
        {m.me_covered_day({ day: agoDay(last.day) })}
        {#if first && first !== last}{m.me_covered_first({ share: first.share })}{/if}
      </p>
    {/if}
    {#if keyboard.here}<p><TextButton label={m.free_covered()} href="/free/covered" /></p>{/if}
  </section>
{/if}

<style>
  section {
    display: grid;
    gap: 1rem;
    max-width: 40rem;
  }

  section h2 {
    font-size: 1.75rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }
</style>
