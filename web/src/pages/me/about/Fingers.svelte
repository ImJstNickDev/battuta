<script lang="ts">
  import { handNow } from "../../../state/numbers";
  import type { Layout } from "../../../learn/types";
  import Hands from "../../../look/Hands.svelte";
  import Upright from "../../../look/Upright.svelte";
  import type { Slowness } from "../../../metrics/times";
  import { m } from "../../../paraglide/messages";
  import type { Keys } from "../facts";
  import { fingerName, shortFinger, slowestOf, strikersOn } from "../fingers";
  import { count } from "../say";

  const { keys, layout }: { keys: Keys; layout: Layout } = $props();

  /** Keys a minute: a taller step is a faster finger, as everywhere here. */
  const paceOf = (one: Slowness | undefined) =>
    one ? Math.round(60_000 / (keys.times.pace * one.times)) : 0;

  const hand = $derived(handNow(layout));
  const strikers = $derived(strikersOn(layout));
  const fingers = $derived(
    strikers.map((finger) => ({
      finger,
      pace: paceOf(keys.times.fingers.find((one) => one.finger === finger)),
    })),
  );
  const most = $derived(Math.max(1, ...fingers.map(({ pace }) => pace)));

  let chosen = $state<number>();
  const finger = $derived(chosen ?? slowestOf(keys.times.fingers)?.finger ?? strikers[0] ?? 6);
  /** Its letters, the slowest first, and then the ones that are too early to tell. */
  const letters = $derived(
    [...keys.byLetter]
      .flatMap(([letter, { strikes, slips, certain }]) => {
        const [reach, ...more] = hand(letter);
        if (reach?.finger !== finger || more.length > 0 || reach.shift || reach.altGr) return [];
        const time = keys.times.letters.find((one) => one.letter === letter);
        return [{ letter, strikes, pace: paceOf(time), ...(certain && { slips }) }];
      })
      .toSorted((one, two) => (one.pace || Infinity) - (two.pace || Infinity)),
  );
  let letter = $state<string>();
  const shown = $derived(letters.find((one) => one.letter === letter) ?? letters[0]);

  const words = $derived({
    space: m.hands_space(),
    shift: m.hands_shift(),
    altGr: m.hands_alt_gr({ system: layout.system }),
    enter: m.hands_enter(),
    backspace: m.hands_backspace(),
    tab: m.hands_tab(),
  });
  const known = $derived(new Set(keys.byLetter.keys()));
</script>

<div class="fingers" role="group" aria-label={m.me_fingers()} style:--count={fingers.length}>
  {#each fingers as { finger: id, pace }, index (id)}
    <button
      type="button"
      class:on={id === finger}
      class:early={pace === 0}
      class:parted={index > 0 && id > 5 && (strikers[index - 1] ?? 9) < 5}
      aria-pressed={id === finger}
      style:--height={pace / most}
      onclick={() => ([chosen, letter] = [id, undefined])}
    >
      <span aria-hidden="true">
        {#if pace > 0}<b><Upright text={count(pace)} /></b>{/if}
        <span class="name"><Upright text={shortFinger(id)} /></span>
      </span>
      <span class="unseen">
        {fingerName(id)}: {pace > 0
          ? m.me_finger_pace({ count: pace, pace: count(pace) })
          : m.me_few()}
      </span>
    </button>
  {/each}
</div>

<section>
  <h2>{fingerName(finger)}</h2>
  {#if shown}
    <div class="keys" role="group" aria-label={m.me_finger_keys()}>
      {#each letters as one (one.letter)}
        <button
          type="button"
          aria-pressed={one.letter === shown.letter}
          onclick={() => (letter = one.letter)}>{one.letter}</button
        >
      {/each}
    </div>
    <p aria-live="polite">
      {#if shown.pace > 0}{m.me_finger_pace({ count: shown.pace, pace: count(shown.pace) })}.{/if}
      {m.me_seen({ count: shown.strikes, times: count(shown.strikes) })}
      {#if shown.slips !== undefined}
        {m.me_key_slips({ count: Math.round((100 * shown.slips) / shown.strikes) })}
      {/if}
    </p>
    <div class="hands"><Hands {layout} {known} wanted={shown.letter} {words} /></div>
  {:else}
    <p>{m.me_finger_none()}</p>
  {/if}
</section>

<style>
  .fingers {
    --tall: max(12rem, calc(230 * var(--d)));

    display: flex;
    gap: 5px;
    align-items: end;
    max-width: calc(8.5rem * var(--count));
    height: calc(var(--tall) + 2rem);
    padding-left: calc(var(--tall) * 5 / 12);
  }

  /* The hands part here. */
  .fingers .parted {
    margin-left: calc(1.5rem + 5px);
  }

  .fingers button {
    flex: 1 1 0;
    min-width: 0;
    height: max(4rem, calc(var(--height) * var(--tall)));
    background: var(--later);
    line-height: 1.2;
    text-align: center;
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  .fingers button > span {
    display: block;
    height: 100%;
    padding-top: 0.5rem;
  }

  .fingers .on {
    background: var(--done);
    color: var(--on-done);
  }

  .fingers button.early {
    height: 2.75rem;
  }

  .fingers b {
    display: block;
    font-size: clamp(1.125rem, 2.6vw, 2.25rem);
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.1;
  }

  /* Eight numbers have no room there, and the one of the chosen finger is written below. */
  @media (max-width: 379px) {
    .fingers b {
      visibility: hidden;
    }
  }

  .name {
    font-size: clamp(0.8125rem, 1.4vw, 1.125rem);
  }

  section {
    display: grid;
    gap: 0.5rem;
  }

  h2 {
    font-size: 2rem;
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.1;
  }

  .keys {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1.5rem;
  }

  .keys button {
    min-width: max(2.25rem, var(--finger));
    font-size: 2.5rem;
    font-weight: 500;
    line-height: 1.2;
    text-align: center;
  }

  .keys [aria-pressed="true"] {
    font-weight: 800;
    text-decoration: underline 4px;
    text-underline-offset: 0.2em;
  }

  .hands {
    position: relative;
    height: max(16rem, calc(300 * var(--d)));
    overflow: clip;
  }

  @media (max-width: 600px) {
    .hands {
      display: none;
    }

    .fingers {
      --tall: 9rem;

      gap: 3px;
    }

    .fingers .parted {
      margin-left: calc(0.75rem + 3px);
    }

    .fingers b {
      font-size: 1rem;
    }

    /* The finger that is pressed has its name below. */
    .name {
      display: none;
    }
  }

  /* Half a number is worse than none: it stands below too, for the finger that is pressed. */
  @media (max-width: 360px) {
    .fingers {
      --tall: 7rem;
    }

    .fingers b {
      display: none;
    }
  }
</style>
