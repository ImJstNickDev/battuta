<script lang="ts">
  import { untrack } from "svelte";
  import { listen } from "../../engine/input";
  import Disc from "../../look/Disc.svelte";
  import { calm, LEAN } from "../../look/stairs";
  import Way from "../../look/Way.svelte";
  import { m } from "../../paraglide/messages";
  import { prepareSounds, soundKey } from "../../state/sounds";
  import Count from "./Count.svelte";
  import Lost from "./Lost.svelte";
  import { Rainfall } from "./rainfall";
  import { directions, nameOf, spelled } from "./say";
  import { Stay } from "./stay.svelte";
  import type { TypingProps } from "./Typing.svelte";

  const { name, language, ground, lines, layout, usual, intro, onfinish, onleave }: TypingProps = $props();

  const SECONDS = 60;
  /** Where the words start, in hundredths of the free width. The order keeps neighbours apart. */
  const COLUMNS = [18, 70, 42, 92, 4, 56, 30, 82];

  interface Drop {
    readonly id: number;
    readonly word: string;
    readonly column: number;
    readonly time: number;
    readonly fate: "falling" | "taken" | "lost";
    /** On the lower row of the two that the ground has. */
    readonly deep: boolean;
  }

  const stay = new Stay(() => onleave());
  const rain = untrack(() => new Rainfall(60_000 / usual));

  let sky: HTMLElement;
  let counter: HTMLElement;
  let drops = $state.raw<readonly Drop[]>([]);
  /** The word being typed, how many of its letters are done, and whether the next one went wrong. */
  let target = $state<number>();
  let typed = $state(0);
  let slipped = $state(false);
  let taken = $state(0);
  /** The words taken, once they have flown up to be counted. */
  let counted = $state(0);
  let lost = $state(0);
  let spoken = $state("");

  let order = 0;
  /** The fall of every word in the air. */
  const landing = new Map<number, Animation>();
  /** Keys meant for a word that has just touched the ground. */
  let deaf = 0;

  /** Time passed since the first letter, without the moments when nobody could type. */
  let before = 0;
  let since = 0;
  const elapsed = () => before + (stay.going ? performance.now() - since : 0);

  const falling = $derived(drops.filter(({ fate }) => fate === "falling"));

  /** The word is over, or left alone: the next letter begins another one. */
  function release(): void {
    rain.leave();
    [target, typed, slipped] = [undefined, 0, false];
  }

  function change(drop: Drop, fate: Drop["fate"], deep = drop.deep): void {
    drops = [...drops.filter(({ id }) => id !== drop.id), { ...drop, fate, deep }];
  }

  /** The ground holds two words in every place: then the older one leaves. */
  function sink(drop: Drop): void {
    if (target === drop.id) release();
    const lying = drops.filter(({ fate, column }) => fate === "lost" && column === drop.column);
    const [older, newer = older] = lying;
    if (lying.length > 1) drops = drops.filter(({ id }) => id !== older?.id);
    change(drop, "lost", newer ? !newer.deep : drop.deep);
    lost += 1;
    pour();
  }

  /** A word taken goes up to the number that counts it. */
  function fly(id: number, word: Element | null): void {
    const counting = () => {
      drops = drops.filter((drop) => drop.id !== id);
      counted += 1;
    };
    if (!word || calm()) return counting();
    const [from, to] = [word.getBoundingClientRect(), counter.getBoundingClientRect()];
    const x = to.left - from.left + (to.width - from.width) / 2;
    const y = to.top - from.top + (to.height - from.height) / 2;
    word.animate([{}, { transform: `translate(${x}px, ${y}px) scale(0.3)` }], {
      duration: 340,
      easing: "cubic-bezier(0.4, 0, 0.8, 0.6)",
      fill: "forwards",
    }).onfinish = counting;
  }

  /** The next word that cannot be mistaken for one already in the air. */
  function choose(): string {
    const waiting = [...lines.slice(order % lines.length), ...lines];
    const initials = new Set(falling.map(({ word }) => word[0]));
    return waiting.find((word) => !initials.has(word[0])) ?? waiting[0] ?? "";
  }

  /** From three words in the air to five, each with the time to type all of them, and less and less to spare. */
  function pour(): void {
    const share = elapsed() / (1000 * SECONDS);
    if (falling.length >= (stay.begun ? Math.round(3 + 2 * share) : 1)) return;
    const word = choose();
    const waiting = falling.reduce((sum, drop) => sum + drop.word.length, word.length);
    const time = Math.max(2400, (2.4 - share) * rain.rhythm * waiting);
    const column = COLUMNS[order % COLUMNS.length] ?? 0;
    // Neighbours do not lie on the same row.
    const deep = COLUMNS.filter((other) => other < column).length % 2 > 0;
    drops = [...drops, { id: order, word, column, time, fate: "falling", deep }];
    order += 1;
  }

  /** Down along the slope of the keys. The browser moves it: no work for each frame. */
  function fall(id: number) {
    return (element: HTMLElement) => {
      const drop = untrack(() => drops.find((one) => one.id === id));
      if (!drop) return;
      const height = sky.clientHeight;
      const room = sky.clientWidth - element.offsetWidth - LEAN * height;
      const left = (Math.max(0, room) * drop.column) / 100;
      const animation = element.animate(
        [
          { transform: `translate(${left}px, -100%)` },
          { transform: `translate(${left + LEAN * height}px, ${height - element.offsetHeight}px)` },
        ],
        { duration: drop.time, fill: "forwards" },
      );
      animation.onfinish = () => {
        if (target === id) deaf = performance.now() + 500;
        sink(drop);
      };
      if (!untrack(() => stay.begun)) {
        // The first one hangs there, until somebody types its first letter.
        animation.currentTime = 0.25 * drop.time;
        animation.pause();
      }
      landing.set(id, animation);
      return () => {
        animation.cancel();
        landing.delete(id);
      };
    };
  }

  function type(key: string, time: number, press: number): void {
    stay.leaving = false;
    if (stay.over || time < deaf || key === " " || key === "\n") return;
    let drop = falling.find(({ id }) => id === target);
    if (!drop) {
      drop = falling.find(({ word }) => word.startsWith(key));
      // A letter that begins no word is meant for none.
      if (!drop) return;
      [target, typed] = [drop.id, 0];
    }
    if (!stay.begun) stay.begun = true;
    const wanted = drop.word[typed] ?? "";
    rain.press(key, wanted, time, press);
    slipped = key !== wanted;
    soundKey(key, slipped, !slipped && typed === drop.word.length - 1);
    if (slipped) {
      say(m.lesson_slip({ typed: nameOf(key), wanted: nameOf(wanted) }));
      return;
    }
    typed += 1;
    say("");
    if (typed < drop.word.length) return;
    const { id } = drop;
    landing.get(id)?.pause();
    release();
    change(drop, "taken");
    taken += 1;
    fly(id, sky.querySelector(`[data-drop="${id}"] > span`));
    pour();
  }

  let quiet: ReturnType<typeof setTimeout> | undefined;
  /** In the pauses: what went wrong, the word that is nearest to the ground, and how to go on. */
  function say(text: string): void {
    clearTimeout(quiet);
    quiet = setTimeout(() => {
      const drop = falling.find(({ id }) => id === target) ?? falling[0];
      const next = drop?.word[typed];
      const word = drop && typed === 0 ? m.lesson_rain_word({ word: spelled(drop.word) }) : "";
      const now = [text, word, next ? directions(layout, next) : ""].join(" ").trim();
      spoken = now === spoken ? `${now}\u00A0` : now;
    }, 500);
  }

  function finish(): void {
    if (stay.over) return;
    release();
    stay.over = true;
    const { strokes, lines: pieces, at } = rain;
    onfinish({
      lines: pieces,
      glue: "",
      manner: "stop",
      at,
      strokes,
      words: { taken, all: taken + lost },
    });
  }

  function start(input: HTMLTextAreaElement) {
    stay.field = input;
    void prepareSounds();
    const silence = listen(input, {
      type,
      erase: () => release(),
      eraseWord: () => release(),
      release: (press, hold) => rain.lift(press, hold),
    });
    input.focus({ preventScroll: true });
    untrack(pour);
    say("");
    return () => {
      clearTimeout(quiet);
      silence();
    };
  }

  // The rain and its clock stop together, and go on together.
  $effect(() => {
    if (!stay.going) return;
    since = performance.now();
    for (const animation of landing.values()) if (animation.playState === "paused") animation.play();
    untrack(pour);
    const pouring = setInterval(pour, 400);
    const ending = setTimeout(finish, 1000 * SECONDS - before);
    return () => {
      before += performance.now() - since;
      clearInterval(pouring);
      clearTimeout(ending);
      for (const animation of landing.values()) if (animation.playState === "running") animation.pause();
    };
  });
</script>

<svelte:head><title>{name} - Battuta</title></svelte:head>
<svelte:window onkeydown={stay.onkeydown} onbeforeunload={stay.onbeforeunload} />

<main class="battuta rain {ground}">
  <header>
    <button type="button" onclick={stay.leave}>{stay.label}</button>
    <Way seconds={SECONDS} begun={stay.begun} paused={!stay.going} />
    <p class="count"><span class="number" bind:this={counter}><Count value={counted} /></span><span>{m.lesson_taken({ count: counted })}</span></p>
  </header>
  <h1 class="unseen">{name}</h1>

  {#if stay.leaving}<p class="ready">{m.lesson_leaving()}</p>
  {:else if !stay.begun}<p class="ready" id="intro">{intro}</p>{/if}
  <div class="sky-above" lang={language} aria-hidden="true" bind:this={sky}>
    {#each drops as drop (drop.id)}
      <!-- Apart from the rest of the word: only another number would start another fall. -->
      {@const id = drop.id}
      {@const done = drop.fate === "taken" ? drop.word.length : id === target ? typed : 0}
      {@const wrong = id === target && slipped ? 1 : 0}
      <p class="drop {drop.fate}" class:target={id === target} class:deep={drop.deep} data-drop={id} {@attach fall(id)}>
        <span><i>{drop.word.slice(0, done)}</i>{#if id === target}<b class="ball"><Disc /></b>{/if}{#if wrong}<em>{drop.word.slice(done, done + 1)}</em>{/if}{drop.word.slice(done + wrong)}</span>
      </p>
    {/each}
  </div>
  <div class="earth">
    {#if lost > 0}<p class="count"><Count value={lost} /><span>{m.lesson_fallen({ count: lost })}</span></p>{/if}
  </div>

  <textarea
    aria-label={m.lesson_rain_field()}
    aria-describedby="intro"
    autocapitalize="off"
    autocomplete="off"
    autocorrect="off"
    spellcheck="false"
    onblur={stay.onblur}
    onfocus={stay.onfocus}
    {@attach start}
  ></textarea>
  <p class="unseen" role="status">{spoken}</p>
  <Lost shown={stay.lost} />
</main>

<style>
  .rain {
    --at: 38vh;
    --tall: calc(103 * var(--d));

    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    height: var(--height);
    min-height: 26rem;
    position: relative;
  }

  /* The words come out from behind it. */
  header {
    position: relative;
    z-index: 4;
    display: grid;
    grid-template-columns: minmax(max-content, 1fr) minmax(0, 40rem) minmax(max-content, 1fr);
    gap: 2.5rem;
    align-items: center;
    min-height: 4.5rem;
    padding: 0 var(--margin);
    background: var(--ground);
  }

  header button {
    justify-self: start;
    text-decoration: underline 1px;
    text-underline-offset: 0.25em;
  }

  header button:hover {
    text-decoration-thickness: 2px;
  }

  .count :global(span) {
    max-width: 6em;
    text-wrap: balance;
  }

  .count {
    display: flex;
    gap: 0.625rem;
    justify-content: end;
    align-items: center;
    line-height: 1.15;
  }

  .sky-above {
    position: relative;
    margin: 0 var(--margin);
  }

  .ready {
    position: absolute;
    z-index: 4;
    inset: 40% var(--margin) auto;
    font-size: max(1.75rem, calc(44 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.02em;
    text-align: center;
  }

  .drop {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 2;
    font-size: max(1.75rem, calc(42 * var(--d)));
    font-kerning: none;
    line-height: 1;
    will-change: transform;
  }

  /* A strip that leans like a key. It is white because it has to be typed. */
  .drop span {
    position: relative;
    z-index: 0;
    display: block;
    padding: 0.36em 0.7em 0.44em;
    color: var(--on-strike);
    font-weight: 600;
    white-space: nowrap;
  }

  .drop span::before {
    position: absolute;
    z-index: -2;
    inset: 0;
    background: var(--strike);
    transform: skewX(var(--lean));
    content: "";
  }

  /* The ink follows the letters, as in a lesson: straight between two of them. */
  .drop i {
    position: relative;
    display: inline-block;
    color: var(--on-done);
    font-style: normal;
  }

  .drop i:not(:empty)::before {
    position: absolute;
    z-index: -1;
    inset: -0.36em 0 -0.44em -1.075em;
    background: var(--done);
    clip-path: polygon(0 0, 100% 0, 100% 100%, 0.75em 100%);
    content: "";
  }

  .target {
    z-index: 3;
  }

  /* The letter to type, while another one was pressed. */
  .drop em {
    color: var(--wrong-on-strike);
    font-style: normal;
    text-decoration: underline 0.1em;
    text-underline-offset: 0.2em;
  }

  /* It stands above the next letter. */
  .ball {
    position: absolute;
    bottom: 100%;
    width: 0.8em;
    height: 0.8em;
    margin-left: -0.12em;
    animation: hop 160ms cubic-bezier(0.3, 0, 0.6, 1);
  }

  @keyframes hop {
    from {
      transform: translateY(-1.2em);
    }
  }

  .taken {
    z-index: 5;
  }

  .taken span {
    color: var(--on-done);
  }

  .taken span::before {
    background: var(--done);
  }

  /* What was lost stays on the ground where it fell. */
  .lost {
    z-index: 1;
  }

  .lost span {
    color: var(--ink);
    transform: translateY(1.5em) scale(0.5);
    transition: transform 260ms ease-out;
  }

  .lost.deep span {
    transform: translateY(2.45em) scale(0.5);
  }

  .lost span::before {
    background: var(--ground);
  }

  .earth {
    display: grid;
    align-content: center;
    justify-content: start;
    height: calc(88 * var(--d));
    padding: 0 var(--margin);
    background: var(--later);
  }

  textarea {
    position: absolute;
    inset: auto 0 0;
    height: 80%;
    opacity: 0;
    resize: none;
  }

  @media (max-width: 860px) {
    header {
      grid-template-columns: auto minmax(0, 1fr) auto;
      gap: 1rem;
    }

    .count :global(span) {
      display: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ball {
      animation: none;
    }

    .lost span {
      transition: none;
    }
  }
</style>
