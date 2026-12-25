<script lang="ts">
  import { onDestroy, tick, untrack } from "svelte";
  import params from "../../../../shared/params.json" with { type: "json" };
  import { inFigures } from "../../app/numbers";
  import Page from "../../app/Page.svelte";
  import type { Slot } from "../../game/types";
  import Disc from "../../look/Disc.svelte";
  import Name from "../../look/Name.svelte";
  import Party from "../../look/Party.svelte";
  import { calm } from "../../look/stairs";
  import TextButton from "../../look/TextButton.svelte";
  import { wear } from "../../look/typeface";
  import Upright from "../../look/Upright.svelte";
  import { tried, worn } from "../../look/worn.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { soundSample } from "../../state/sounds";
  import { keyboard } from "../../look/keyboard.svelte";
  import { factsOf, hintOf } from "./facts";
  import { goodsOf, KINDS, newsOf, shareOf, type Good, type GoodState } from "./goods";
  import Offer from "./Offer.svelte";
  import Stand from "./Stand.svelte";
  import Thing from "./Thing.svelte";

  const KIND_NAMES = {
    ball: m.shop_kind_ball,
    metronome: m.shop_kind_metronome,
    colours: m.shop_kind_colours,
    trail: m.shop_kind_trail,
    party: m.shop_kind_party,
    voice: m.shop_kind_voice,
    typeface: m.shop_kind_typeface,
    title: m.shop_kind_title,
    plate: m.shop_kind_plate,
    pause: m.shop_kind_pause,
  };
  const ABOUT = {
    ball: m.shop_about_ball,
    metronome: m.shop_about_metronome,
    colours: m.shop_about_colours,
    trail: m.shop_about_trail,
    party: m.shop_about_party,
    voice: m.shop_about_voice,
    typeface: m.shop_about_typeface,
    title: m.shop_about_title,
    plate: m.shop_about_plate,
    pause: m.shop_about_pause,
  };
  const STEPS: Readonly<Record<GoodState, "done" | "later" | "far">> = {
    worn: "done",
    yours: "done",
    open: "later",
    far: "far",
    prize: "far",
    season: "far",
    after: "far",
  };

  const news = $derived(newsOf(app.wallet.owned, app.settings.shown));
  let slot = $state<Slot>(untrack(() => news[0]?.slot) ?? "ball");
  const goods = $derived(goodsOf(slot, app));

  /** The next kind with something won: the ball calls from there. */
  const calling = $derived(KINDS.find((kind) => kind !== slot && news.some((item) => item.slot === kind)));

  const isNew = ({ id }: Good) => news.some((item) => item.id === id);

  /** Where the ball comes from when a kind of things opens, and where it goes. */
  let from = $state(0);
  let at = $state(0);
  // A pause is bought after the other.
  const here = $derived(slot === "pause" ? Math.min(app.streak.pauses, goods.length - 1) : at);
  const good = $derived(goods[here]);

  let stand = $state<ReturnType<typeof Stand>>();
  /** Things that have happened on the white step: a party begins again at each. */
  let turn = $state(0);
  /** What was just bought, until the ball moves on. */
  let bought = $state(false);
  let busy = $state(false);
  let tall = $state(innerHeight);

  const tempo = $derived(params.ranks[app.rank.standing?.rank ?? 0]?.tempo ?? 60);
  /** These are seen on a name. */
  const named = $derived(slot === "title" || slot === "plate");
  const facts = $derived(good ? factsOf(slot, good, app, bought) : []);

  function open(next: Slot): void {
    slot = next;
    turn = 0;
    bought = false;
    const on = next === "pause" ? "" : (tried[next] ?? app.settings[next]);
    from = next === "pause" ? here : goods.findIndex(({ id }) => id === on);
    const won = goods.findIndex(isNew);
    at = won < 0 ? from : won;
    prepare();
  }

  async function show(next: Slot): Promise<void> {
    letGo();
    open(next);
    await tick();
    // The ball may be there already.
    takeFocus();
    // In a small window the steps are below the kinds.
    document
      .querySelector(".stand")
      ?.scrollIntoView({ block: "end", behavior: calm() ? "auto" : "smooth" });
  }

  /** What was pressed must not hear the space bar any more: now it is for the thing under the ball,
   * whose name takes the focus when the ball is there. */
  function letGo(): void {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  function takeFocus(): void {
    document.querySelector<HTMLElement>(".now h2")?.focus({ preventScroll: true });
  }

  /** A way to jump has to be on before the ball jumps. Everything else is on when it lands. */
  function prepare(): void {
    if (slot === "trail") put();
  }

  function put(): void {
    if (slot === "pause" || !good) return;
    if (good.id === app.settings[slot]) delete tried[slot];
    else tried[slot] = good.id;
  }

  function choose(index: number): void {
    if (slot === "pause" || !goods[index] || index === at) return;
    letGo();
    at = index;
    bought = false;
    prepare();
  }

  async function onland(): Promise<void> {
    put();
    turn++;
    if (slot === "voice" && good) void soundSample(good.id);
    if (good && isNew(good))
      app.set("shown", [...app.settings.shown, good.id]);
    // Again on the same step: the focus is where somebody wants it.
    if (document.activeElement !== document.body) return;
    await tick();
    takeFocus();
  }

  async function onpress(): Promise<void> {
    if (!good) return;
    if (good.state === "open" && good.item) {
      busy = true;
      setTimeout(() => (busy = false), 700);
      if (!(await app.buy(good.item))) return;
      bought = true;
      stand?.repeat();
    } else if (good.state === "yours" && slot !== "pause") {
      app.set(slot, good.id);
      delete tried[slot];
      // Whoever puts a sound on wants to hear it.
      if (slot === "voice") app.set("sounds", { ...app.settings.sounds, keys: true });
      // The button goes away, and the focus with it.
      await tick();
      if (document.activeElement === document.body) takeFocus();
    }
  }

  function again(): void {
    letGo();
    stand?.repeat();
  }

  function onkeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    const across = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (across) {
      event.preventDefault();
      choose(at + across);
      return;
    }
    const down = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    // A page that does not fit in the window needs these to move.
    if (!down || document.documentElement.scrollHeight > innerHeight) return;
    event.preventDefault();
    const next = KINDS[KINDS.indexOf(slot) + down];
    if (next) void show(next);
  }

  function takeOff(): void {
    for (const kind of KINDS) if (kind !== "pause") delete tried[kind];
  }

  function undress(): void {
    takeOff();
    void show(slot);
  }

  open(untrack(() => slot));
  $effect(() => void wear(worn.typeface));
  onDestroy(takeOff);
</script>

<svelte:window {onkeydown} bind:innerHeight={tall} />

{#snippet told()}
  <ul class="kinds" role="list" aria-label={m.shop_kinds()}>
    {#each KINDS as kind (kind)}
      {@const fresh = kind !== slot && news.some((item) => item.slot === kind)}
      {@const next = fresh && kind === calling}
      <li class:on={kind === slot} class:fresh class:next>
        <button type="button" aria-current={kind === slot || undefined} onclick={() => show(kind)}
          ><Upright text={KIND_NAMES[kind]()} />{#if next}<i><Disc /></i>{/if}{#if fresh}<span class="unseen">, {m.shop_news()}</span>{/if}</button
        >
      </li>
    {/each}
  </ul>
  <p>
    {ABOUT[slot]()}
    {#if keyboard.here && ["ball", "voice", "typeface"].includes(slot)}{m.shop_type()}{/if}
    {#if Object.keys(tried).some((kind) => kind !== slot)}<TextButton label={m.shop_undress()} onpress={undress} />{/if}
  </p>
  {#if !named && (worn.title || worn.plate !== "plain")}<div class="me">{@render me()}</div>{/if}
{/snippet}

{#snippet me()}
  <Name name={app.info?.me?.name ?? m.shop_you()} ball={worn.ball} title={worn.title} plate={worn.plate} />
{/snippet}

<!-- A piece of the ground, as in the lists where the others see it. -->
{#snippet row()}<div class="battuta lime row"><div>{@render me()}</div></div>{/snippet}

{#snippet words(one: Good)}
  <b><Upright text={one.name} /></b>
  <span><Upright text={isNew(one) ? m.shop_won() : hintOf(one, app)} /></span>
{/snippet}

<!-- Smaller than after a stop: it has to stay below the words. -->
{#snippet party(x: number, y: number, d: number)}
  {#key turn}
    <Party {x} {y} d={(tall > 760 ? 0.52 : 0.44) * d} begun points={0} unit="" line={m.shop_line()} />
  {/key}
{/snippet}

<Page
  over
  ground="lime"
  here="shop"
  title={m.shop_points({ count: app.wallet.balance, points: inFigures(app.wallet.balance) })}
  name={m.shop_name()}
  {told}
>
  {#key slot}
    <Stand
      bind:this={stand}
      count={goods.length}
      {here}
      {from}
      {tempo}
      slim={slot === "pause" ? 150 : 114}
      lookOf={(index) => STEPS[goods[index]?.state ?? "far"]}
      party={slot === "party" && turn > 0 && worn.party !== "plain" ? party : undefined}
      {onland}
    >
      {#snippet step(index, now)}
        {@const one = goods[index]}
        {#if one && now}
          <Offer
            {slot}
            good={one}
            {facts}
            share={shareOf(one, app)}
            sample={named ? row : undefined}
            {tempo}
            {busy}
            {onpress}
            onagain={["voice", "trail", "party"].includes(slot) ? again : undefined}
            still={slot === "party" && turn > 0}
          />
        {:else if one && slot === "pause"}<div class="sign">{@render words(one)}</div>
        {:else if one}
          <button
            type="button"
            class="sign"
            class:fresh={isNew(one)}
            onclick={() => choose(index)}>{@render words(one)}</button
          >
        {/if}
      {/snippet}
      {#snippet thing(index)}
        {@const one = goods[index]}
        {#if one}
          <div class="thing"><Thing {slot} id={one.id || "plain"} /></div>
        {/if}
      {/snippet}
    </Stand>
  {/key}
</Page>
<div class="unseen" aria-live="polite" aria-atomic="true">
  {#if turn > 0}{#each facts as fact, index (index)}<p>{fact}</p>{/each}{/if}
</div>

<style>
  .kinds {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    align-items: end;
    /* The row stays whole beside the steps, which are still low there. */
    width: max-content;
    max-width: calc(100vw - 2 * var(--margin) - 1rem);
    font-size: max(1.125rem, calc(18 * var(--d)));
    margin: calc(12 * var(--d)) 0 calc(8 * var(--d)) 0.75rem;
  }

  /* The pen goes far below the title, where the ball hops. */
  :global(:root[style*="calligraphy"]) .kinds {
    margin-top: calc(26 * var(--d));
  }

  .kinds li {
    background: var(--later);
    font-weight: 700;
    line-height: 1;
    transform: skewX(var(--lean));
  }

  .kinds button {
    min-height: max(1.9em, var(--finger));
    padding: 0 0.55em;
  }

  .kinds li:hover {
    background: color-mix(in oklab, var(--later), var(--ink) 14%);
  }

  .kinds .on,
  .kinds .on:hover {
    background: var(--done);
    color: var(--on-done);
  }

  /* Just won. */
  .kinds .fresh {
    background: var(--you);
  }

  .fresh {
    color: var(--on-you);
  }

  .kinds .next {
    margin-top: 0.8em;
  }

  /* It hops as it does while it waits on a step. */
  .kinds i {
    position: absolute;
    bottom: 100%;
    left: 50%;
    width: 0.8em;
    transform: skewX(calc(-1 * var(--lean))) translateX(-50%);
  }

  .kinds i :global(svg) {
    animation: hop 0.9s 1s 4;
  }

  @keyframes hop {
    50% {
      transform: translateY(-60%);
      animation-timing-function: ease-in;
    }

    from {
      animation-timing-function: ease-out;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .kinds i :global(svg) {
      animation: none;
    }
  }

  .me {
    width: fit-content;
    margin: calc(10 * var(--d)) 0 0 -0.75rem;
  }

  .row {
    width: 100%;
  }

  .row > div {
    transform: skewX(calc(-1 * var(--lean)));
  }

  /* The ball needs the place below the words. Spaced letters fill the one beside them. */
  @media (min-width: 1200px) {
    :global(:root:not([data-spaced])) .me {
      position: absolute;
      top: 4.75rem;
      right: var(--margin);
      margin: 0;
    }
  }

  .thing {
    --size: calc(78 * var(--d));
  }

  .sign {
    --high: calc(78 * var(--d));

    position: absolute;
    z-index: 0;
    /* The thing that stands on the step is a part of it. */
    inset: calc(-1 * var(--high)) 0 0;
    display: grid;
    align-content: start;
    padding: calc(var(--high) + 12 * var(--d)) 0.25rem 0 max(0.625rem, calc(12 * var(--d)));
    font-size: max(1rem, calc(18 * var(--d)));
    line-height: 1.2;
    text-align: left;
  }

  .sign::before {
    position: absolute;
    z-index: -1;
    inset: var(--high) 0 0;
    content: "";
  }

  .sign.fresh::before {
    background: var(--you);
  }

  button.sign:hover::before {
    background: color-mix(in oklab, currentcolor 14%, transparent);
  }

  .sign.fresh:hover::before {
    background: color-mix(in oklab, var(--you), var(--on-you) 14%);
  }
</style>
