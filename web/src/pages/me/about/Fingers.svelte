<script lang="ts">
  import { handOn } from "../../../learn/measure";
  import type { Layout } from "../../../learn/types";
  import Hands from "../../../look/Hands.svelte";
  import Upright from "../../../look/Upright.svelte";
  import type { Slowness } from "../../../metrics/times";
  import { m } from "../../../paraglide/messages";
  import type { Keys } from "../facts";
  import { fingerName, FINGERS, shortFinger, slowestOf } from "../fingers";
  import { count } from "../say";

  const { keys, layout }: { keys: Keys; layout: Layout } = $props();

  /** Keys a minute: a taller step is a faster finger, as everywhere here. */
  const paceOf = (one: Slowness | undefined) =>
    one ? Math.round(60_000 / (keys.times.pace * one.times)) : 0;

  const hand = $derived(handOn(layout));
  const fingers = $derived(
    FINGERS.map((finger) => ({
      finger,
      pace: paceOf(keys.times.fingers.find((one) => one.finger === finger)),
    })),
  );
  const most = $derived(Math.max(1, ...fingers.map(({ pace }) => pace)));

  let chosen = $state<number>();
  const finger = $derived(chosen ?? slowestOf(keys.times.fingers)?.finger ?? FINGERS[0]);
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

<div class="fingers" role="group" aria-label={m.me_fingers()}>
  {#each fingers as { finger: id, pace } (id)}
    <button
      type="button"
      class:on={id === finger}
      class:early={pace === 0}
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
          : m.me_finger_early()}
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
      {shown.pace > 0
        ? m.me_key_pace({ key: shown.letter, count: shown.pace, pace: count(shown.pace) })
        : m.me_key_early({ key: shown.letter })}
      {m.me_key_seen({ count: shown.strikes, times: count(shown.strikes) })}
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

    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr)) 1.5rem repeat(4, minmax(0, 1fr));
    gap: 5px;
    align-items: end;
    max-width: 68rem;
    height: calc(var(--tall) + 2rem);
    padding-left: calc(var(--tall) * 5 / 12);
  }

  /* The hands part here. */
  .fingers button:nth-child(5) {
    grid-column: 6;
  }

  .fingers button {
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
    min-width: 2.25rem;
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

      grid-template-columns: repeat(4, minmax(0, 1fr)) 0.75rem repeat(4, minmax(0, 1fr));
      gap: 3px;
    }

    .fingers b {
      font-size: 1rem;
    }

    /* The finger that is pressed has its name below. */
    .name {
      display: none;
    }
  }
</style>
