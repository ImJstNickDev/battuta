<script lang="ts">
  import { daysBetween } from "../../../game/calendar";
  import type { Met } from "../../../learn/due";
  import type { Layout } from "../../../learn/types";
  import Rows from "../../../look/Rows.svelte";
  import type { Slowness } from "../../../metrics/times";
  import { m } from "../../../paraglide/messages";
  import { app } from "../../../state/app.svelte";
  import { metNow } from "../../../state/numbers";
  import {
    announced,
    type BoardKey,
    boardOf,
    byTimeLost,
    lastOn,
    slowestKeys,
  } from "../board";
  import type { Keys } from "../facts";
  import { handsIn } from "../fingers";
  import { SAME } from "../heads";
  import { count, dayAfter, keyName, list } from "../say";
  import { take } from "../take";
  import Beam from "./Beam.svelte";

  const { keys, layout }: { keys: Keys; layout: Layout } = $props();

  const board = $derived(boardOf(layout, keys.met));
  /** When each was typed, on the keyboard in use: the exercises look at no other. */
  let met = $state.raw<ReadonlyMap<string, Met>>();
  $effect(() =>
    take(metNow(), (found) => {
      met = found;
    }),
  );
  const days = $derived((layout.id === app.settings.layout && met) || new Map<string, Met>());
  const due = $derived(app.path ? announced(app.path, days, app.today) : []);
  /** The day, once a week has gone by. */
  const sinceOf = ({ code }: BoardKey) => {
    const last = lastOn(layout, code, days);
    return last && daysBetween(last, app.today) >= 7 ? last : undefined;
  };
  /** A letter has its speed inside the words, any other key wherever it is. */
  const missing = (name: string, needed: number) =>
    /^\p{L}/u.test(name)
      ? m.me_key_early({ count: needed })
      : m.me_key_early_mark({ count: needed });
  let chosen = $state<string>();
  const key = $derived(
    board.find(({ code }) => code === chosen) ??
      slowestKeys(board)[0] ??
      byTimeLost(board)[0],
  );

  /** Times the usual pace that fill a key. */
  const FULL = 1.5;
  const paceOf = (times: number) => Math.round(60_000 / (keys.times.pace * times));
  const paceWords = (times: number) => {
    const pace = paceOf(times);
    return m.me_finger_pace({ count: pace, pace: count(pace) });
  };

  /** The rows and the columns that a small window has room for: only the keys that were met. */
  const edgesOf = (some: readonly BoardKey[]) => {
    const lanes = some.map(({ lane }) => lane);
    const from = Math.min(...lanes);
    return { from, wide: Math.max(...lanes) - from + 1 };
  };
  const all = $derived(edgesOf(board));
  const near = $derived(edgesOf(board.filter((one) => one.known || sinceOf(one))));

  function onkeydown(event: KeyboardEvent): void {
    // The space bar goes down the page, as everywhere.
    if (event.ctrlKey || event.metaKey || event.code === "Space") return;
    if (board.some(({ code }) => code === event.code)) chosen = event.code;
  }

  const WAYS: Readonly<Record<string, readonly [row: number, lane: number]>> = {
    ArrowLeft: [0, -1],
    ArrowRight: [0, 1],
    ArrowUp: [-1, 0],
    ArrowDown: [1, 0],
  };
  /** The whole keyboard is one stop of the Tab key, and the arrows walk on it. */
  function walk(event: KeyboardEvent): void {
    const way = WAYS[event.key];
    if (!way || !key) return;
    event.preventDefault();
    const [down, right] = way;
    const row = board.filter((one) => one.row === key.row + down && one !== key);
    const next = row
      .filter(({ lane }) => (lane - key.lane) * right >= 0)
      .toSorted((one, two) => Math.abs(one.lane - key.lane) - Math.abs(two.lane - key.lane))[0];
    if (!next) return;
    chosen = next.code;
    const buttons = (event.currentTarget as HTMLElement).parentElement?.querySelectorAll("button");
    buttons?.[board.indexOf(next)]?.focus();
  }

  const inUse = $derived(handsIn(layout));
  const handOf = (hand: number) => keys.times.hands.find((one) => one.hand === hand);
  const rowOf = (row: number) => keys.times.rows.find((one) => one.row === row);
  const sides = $derived(
    [
      // One hand alone has nothing to be compared with.
      ...(inUse.hands === "one"
        ? []
        : [
            { name: m.me_hand_left(), time: handOf(0) },
            { name: m.me_hand_right(), time: handOf(1) },
          ]),
      { name: m.me_sign_digits(), time: keys.specials.digits },
      { name: m.me_row_top(), time: rowOf(1) },
      { name: m.me_row_home(), time: rowOf(2) },
      { name: m.me_row_bottom(), time: rowOf(3) },
    ].map(({ name, time }: { name: string; time?: Partial<Slowness> | undefined }) => ({
      name,
      times: time?.times,
    })),
  );
  const most = $derived(Math.max(...sides.map(({ times }) => (times ? 1 / times : 0))));
</script>

<svelte:window {onkeydown} />

<!-- Each key fills up with the time that it takes beyond a normal one. -->
<div class="box">
  <div
    class="board"
    role="group"
    aria-label={m.me_keys_board()}
    style:--from={all.from}
    style:--wide={all.wide}
    style:--from-met={near.from}
    style:--wide-met={near.wide}
  >
    {#each board as one (one.code)}
      {@const { code, name, row, lane, known } = one}
      {@const time = known?.time}
      <button
        type="button"
        class:early={!time}
        class:new={!known && !sinceOf(one)}
        class:space={code === "Space"}
        aria-pressed={one === key}
        tabindex={one === key ? 0 : -1}
        style:--row={row}
        style:--lane={lane}
        onclick={() => (chosen = code)}
        onkeydown={walk}
      >
        <span class="unseen">{keyName(name)}: {time ? paceWords(time.times) : m.me_few()}</span>
        <b aria-hidden="true">{name || m.hands_space()}</b>
        {#if time && time.times > 1}
          <i aria-hidden="true" style:--share={Math.min(1, (time.times - 1) / (FULL - 1))}>
            <b>{name || m.hands_space()}</b>
          </i>
        {/if}
      </button>
    {/each}
  </div>
</div>

{#if due.length > 0}
  <p>{m.me_keys_due({ keys: list(due.map(keyName)) })}</p>
{/if}

{#if key}
  {@const { known, name } = key}
  {@const since = sinceOf(key)}
  <section aria-live="polite" aria-atomic="true">
    <h2>{name || m.hands_space()}</h2>
    {#if !known}
      <p>{since ? m.me_key_since(dayAfter(since)) : m.me_key_none()}</p>
    {:else}
      {@const { time, needed, instead } = known}
      {@const same = time && time.times <= SAME && count(time.times, 1) === "1"}
      <p>
        {#if time}
          {paceWords(time.times)}.
          {same ? m.me_key_same() : m.me_pairs_times({ times: count(time.times, 1) })}
          <!-- A few seconds beside “as long as a normal key” would say the opposite. -->
          {#if !same && Math.round(time.lost) > 0}
            {m.me_key_lost({ count: Math.round(time.lost), seconds: count(Math.round(time.lost)) })}
          {/if}
        {:else}
          {missing(name, needed)}
        {/if}
      </p>
      <p>
        {m.me_key_seen({ count: known.strikes, times: count(known.strikes) })}
        {#if known.certain}
          {m.me_key_wrong({ count: Math.round((100 * known.slips) / known.strikes) })}
        {/if}
        {#if instead}
          {m.me_key_instead({
            count: instead.times,
            key: keyName(instead.typed),
            times: count(instead.times),
          })}
        {/if}
        {#if since}{m.me_key_since(dayAfter(since))}{/if}
      </p>
    {/if}
  </section>
{/if}

<section class="sides">
  <h2>{m.me_sides(inUse)}</h2>
  <Rows label={m.me_sides(inUse)} items={sides} key={(side) => side.name}>
    {#snippet row({ name: side, times })}
      <h3>{side}</h3>
      {#if times}
        <Beam share={1 / times / most} />
        <p>{paceWords(times)}</p>
      {:else}
        <p>{m.me_few()}</p>
      {/if}
    {/snippet}
  </Rows>
</section>

<style>
  .box {
    max-width: 82rem;
    container-type: inline-size;
  }

  /* The columns of the keys lean by 5 every 12, so each row begins that much further right. */
  .board {
    --tall: clamp(2.75rem, 7cqi, 5.5rem);
    --shift: calc(var(--tall) * 5 / 12);
    --key: calc((100cqi - 4 * var(--shift)) / var(--wide));

    position: relative;
    height: calc(5 * var(--tall));
  }

  button {
    position: absolute;
    top: calc(var(--row) * var(--tall));
    left: calc((var(--lane) - var(--from)) * var(--key) + (var(--row) + 1) * var(--shift));
    width: calc(var(--key) - 5px);
    height: calc(var(--tall) - 5px);
    background: var(--later);
    line-height: 1;
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  .space {
    left: calc((1.5 - var(--from)) * var(--key) + (var(--row) + 1) * var(--shift));
    width: calc(5 * var(--key));
  }

  .early {
    background: none;
  }

  /* The same letter twice: what covers the first one shows the second. */
  b {
    position: absolute;
    bottom: calc(var(--tall) * 0.36);
    left: 0;
    width: 100%;
    font-size: clamp(1.125rem, 2.6cqi, 2.125rem);
    font-weight: 700;
    text-align: center;
    transform: skewX(calc(-1 * var(--lean)));
  }

  .space b {
    font-size: clamp(1rem, 1.6cqi, 1.25rem);
  }

  /* Never up to the top: what is left says which key is chosen, on a full one too. */
  i {
    position: absolute;
    inset: auto 0 0;
    height: calc(var(--share) * 80%);
    overflow: clip;
    background: var(--done);
    color: var(--on-done);
    font-style: normal;
  }

  [aria-pressed="true"] {
    background: var(--strike);
    color: var(--on-strike);
  }

  section {
    display: grid;
    gap: 0.25rem;
  }

  h2 {
    font-size: 2rem;
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.1;
  }

  h3 {
    margin: 0;
  }

  @media (max-width: 600px) {
    /* Each key needs room for a finger, so the ones that were never met are not there. */
    .box {
      margin-inline: calc(0.5rem - var(--margin));
    }

    .board {
      --from: var(--from-met) !important;
      --wide: var(--wide-met) !important;
    }

    .new {
      display: none;
    }

    button {
      width: calc(var(--key) - 3px);
    }
  }

  @media (forced-colors: active) {
    [aria-pressed="true"] {
      outline: 2px solid var(--ink);
    }
  }
</style>
