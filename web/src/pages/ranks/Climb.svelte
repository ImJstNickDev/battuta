<script lang="ts">
  import params from "../../../../shared/params.json";
  import { type Snippet, untrack } from "svelte";
  import { nameOf, placeOf, speedOf, STANDINGS } from "../../game/ranks";
  import type { Standing } from "../../game/types";
  import Emblem from "../../look/Emblem.svelte";
  import Stairs from "../../look/Stairs.svelte";
  import Upright from "../../look/Upright.svelte";
  import { figureOf, LETTERS_IN_A_WORD } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { soundEnd } from "../../state/sounds";
  import { inWords } from "./speeds";

  interface Props {
    /** Where the ball stands, and where a test found it: `null` is below the first rank. */
    standing: Standing;
    from?: Standing | null | undefined;
    /** The place is a guess, not a rank: without its emblem. */
    guess?: boolean;
    /** What the white step says. */
    children: Snippet;
  }

  const { standing, from, guess = false, children }: Props = $props();

  /** Two steps behind and four ahead. Near the top there are fewer ahead, and two more behind. */
  const [BEHIND, SHOWN, LEAST] = [2, 7, 5];

  const place = $derived(placeOf(standing));
  const first = $derived(Math.max(0, Math.min(place - BEHIND, STANDINGS.length - LEAST)));
  const count = $derived(Math.min(SHOWN, STANDINGS.length - first));
  /** The ball comes from below the steps in sight, or from one of them. */
  const start = $derived(from === undefined ? undefined : Math.max(-1, from ? placeOf(from) - first : -1));
  const arrived = $derived(start !== undefined && start !== place - first);
  const { unit } = $derived(app.settings);

  /** The blow of a new block, or the building of a new emblem. */
  const sound = () =>
    untrack(() => {
      const rank = standing.rank > (from?.rank ?? -1);
      if (arrived) void soundEnd({ stars: 0, rank, level: !rank });
    });
</script>

<Stairs
  {count}
  here={place - first}
  from={start}
  climb
  tempo={params.ranks[standing.rank]?.tempo ?? 0}
  behindFirst={first > 0 || start === -1}
  need={364}
>
  {#snippet step(index, state)}
    {@const one = STANDINGS[first + index]}
    {#if state === "now"}
      <div class="strike">{@render children()}</div>
      {#if !guess}<!-- It is built when the ball lands. -->
      <div class="mine" {@attach sound}><Emblem {standing} from={arrived ? (from ?? { rank: -1, division: 0 }) : undefined} size={arrived ? 162 : 130} /></div>{/if}
    {:else if one}
      {@const speed = speedOf(one) * LETTERS_IN_A_WORD}
      <div class="other">
        <div class="emblem"><Emblem standing={one} size={66} /></div>
        <p class="name"><Upright text={nameOf(one)} /></p>
        {#if speed > 0}
          <p class="speed" aria-hidden="true"><Upright text={String(figureOf(speed, unit))} /></p>
          <!-- The last step has room for what the numbers are. -->
          {#if index === count - 1}<p class="unit" aria-hidden="true"><Upright text={m.ranks_unit({ unit })} /></p>{/if}
          <p class="unseen">{inWords(speed, unit)}, {state === "done" ? m.ranks_passed() : m.ranks_ahead()}</p>
        {:else}<p class="begin"><Upright text={m.ranks_begin()} /></p>{/if}
      </div>
    {/if}
  {/snippet}
</Stairs>

<style>
  /* It stands on its step, at the right of the ball, and does not lean with it. */
  .mine {
    position: absolute;
    right: calc(14 * var(--d));
    bottom: 100%;
    transform: skewX(calc(-1 * var(--lean)));
    transform-origin: 0 100%;
  }

  /* Beside the ball there is less room on a phone. */
  @media (max-width: 640px) {
    .mine {
      right: 0;
      transform: skewX(calc(-1 * var(--lean))) scale(0.82);
      transform-origin: 100% 100%;
    }
  }

  .other {
    --left: max(0.625rem, calc(14 * var(--d)));

    padding: calc(12 * var(--d)) 0 0 var(--left);
    white-space: nowrap;
  }

  .emblem {
    width: fit-content;
    margin: 0 0 calc(4 * var(--d)) calc(4 * var(--d));
    transform: skewX(calc(-1 * var(--lean)));
  }

  /* On a narrow step there has to be room for "Moderato 3". */
  .name {
    margin-left: -0.25rem;
    font-size: min(max(1.0625rem, calc(23 * var(--d))), calc((var(--narrow) - var(--left)) / (5.6 + 10 * var(--spaced))));
    font-weight: 700;
    letter-spacing: -0.03em;
  }

  .speed {
    font-size: max(1.75rem, calc(46 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.1;
  }

  .unit {
    font-size: max(1rem, calc(20 * var(--d)));
  }

  /* Only the beginning of the last step is in the window. The title has the same words. */
  @media (max-width: 1100px) {
    .unit {
      display: none;
    }
  }

  .begin {
    font-size: max(1rem, calc(16 * var(--d)));
    white-space: normal;
  }

  /* As narrow as this only with the page enlarged four times: the words have to fit. */
  @media (max-width: 360px) {
    .strike :global(:is(p, button)) {
      font-size: 1rem;
    }
  }
</style>
