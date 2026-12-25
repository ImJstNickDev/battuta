<script lang="ts">
  import { untrack } from "svelte";
  import { listen } from "../../engine/input";
  import { afresh } from "../../look/aloud";
  import Disc from "../../look/Disc.svelte";
  import { calm, LEAN } from "../../look/stairs";
  import Way from "../../look/Way.svelte";
  import { m } from "../../paraglide/messages";
  import { prepareSounds, soundKey } from "../../state/sounds";
  import Count from "./Count.svelte";
  import Lost from "./Lost.svelte";
  import { type Lane, laneFor, Rainfall } from "./rainfall";
  import { directions, nameOf, spelled } from "./say";
  import { Stay } from "./stay.svelte";
  import type { TypingProps } from "./Typing.svelte";

  const { name, language, ground, lines, layout, usual, intro, seconds = 60, onfinish, onleave }: TypingProps = $props();

  /** Where the words start, in hundredths of the free width. The order keeps apart those that follow each other. */
  const COLUMNS = [18, 70, 42, 92, 4, 56, 30, 82];

  interface Drop {
    readonly id: number;
    readonly word: string;
    /** Where it lies, once it is lost. */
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
  /** Which of the `COLUMNS` each of them has, with the place that it takes there. */
  const lanes = new Map<number, Lane>();
  /** The share of the way that a word needs to come out whole. */
  let own = 0;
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

  function change(drop: Drop, fate: Drop["fate"]): void {
    drops = [...drops.filter(({ id }) => id !== drop.id), { ...drop, fate }];
  }

  /** The ground holds two words in every place: then the older one leaves. */
  function sink(drop: Drop): void {
    if (target === drop.id) release();
    const column = (drop.id + (lanes.get(drop.id)?.turn ?? 0)) % COLUMNS.length;
    const lying = drops.filter((other) => other.fate === "lost" && other.column === column);
    const [older, newer = older] = lying;
    if (lying.length > 1) drops = drops.filter(({ id }) => id !== older?.id);
    // Neighbours do not lie on the same row.
    const deep = newer ? !newer.deep : COLUMNS.filter((other) => other < (COLUMNS[column] ?? 0)).length % 2 > 0;
    change({ ...drop, column, deep }, "lost");
    lost += 1;
    lanes.delete(drop.id);
    hurry();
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

  /** How far a word has come: below zero it still waits for those before it, out of sight. */
  const wayOf = (id: number) => Number(landing.get(id)?.currentTime) - (lanes.get(id)?.wait ?? 0);

  /**
   * Where a word has gone there is room for the one that was waiting behind it. In a narrow window
   * all of them wait: the first one is in sight at once, or there would be nothing to type.
   */
  function hurry(): void {
    for (const [id, animation] of landing) {
      const [lane, passed] = [lanes.get(id), wayOf(id)];
      if (!lane || passed >= 0) continue;
      const met = [...lanes].some(
        ([other, { left, right }]) =>
          other !== id && wayOf(other) > passed && left < lane.right && lane.left < right,
      );
      if (!met) animation.currentTime = lane.wait;
    }
    const [first] = [...lanes].toSorted(([one], [other]) => wayOf(other) - wayOf(one));
    if (!first) return;
    const [id, { wait, time }] = first;
    const animation = landing.get(id);
    if (animation && wayOf(id) < own * time) animation.currentTime = wait + own * time;
  }

  /** The next word that cannot be mistaken for one already in the air. */
  function choose(): string {
    const waiting = [...lines.slice(order % lines.length), ...lines];
    const initials = new Set(falling.map(({ word }) => word[0]));
    return waiting.find((word) => !initials.has(word[0])) ?? waiting[0] ?? "";
  }

  /** From three words in the air to five, each with the time to type all of them, and less and less to spare. */
  function pour(): void {
    const share = elapsed() / (1000 * seconds);
    if (falling.length >= (stay.begun ? Math.round(3 + 2 * share) : 1)) return;
    const word = choose();
    const waiting = falling.reduce((sum, drop) => sum + drop.word.length, word.length);
    const time = Math.max(2400, (2.4 - share) * rain.rhythm * waiting);
    drops = [...drops, { id: order, word, column: 0, time, fate: "falling", deep: false }];
    order += 1;
  }

  /** Down along the slope of the keys. The browser moves it: no work for each frame. */
  function fall(id: number) {
    return (element: HTMLElement) => {
      const drop = untrack(() => drops.find((one) => one.id === id));
      if (!drop) return;
      const height = sky.clientHeight;
      own = element.offsetHeight / height;
      const wide = Math.max(0, sky.clientWidth - element.offsetWidth);
      // Where the sky is narrow the words fall steeper, or they would leave it.
      const across = Math.min(LEAN * height, wide / 2);
      const others = [...landing].flatMap(([other, { currentTime }]) => {
        const lane = lanes.get(other);
        return lane ? [{ ...lane, passed: Number(currentTime) }] : [];
      });
      const lane = laneFor(
        COLUMNS.map((_, turn) => ((wide - across) * (COLUMNS[(id + turn) % COLUMNS.length] ?? 0)) / 100),
        { width: element.offsetWidth, time: drop.time, near: 1.5 * own },
        others,
      );
      const { left, wait, time } = lane;
      lanes.set(id, lane);
      const animation = element.animate(
        [
          { transform: `translate(${left}px, -100%)` },
          { transform: `translate(${left + across}px, ${height - element.offsetHeight}px)` },
        ],
        { duration: time, delay: wait, fill: "both" },
      );
      animation.onfinish = () => {
        if (target === id) deaf = performance.now() + 500;
        sink(drop);
      };
      if (!untrack(() => stay.begun)) {
        // The first one hangs there, until somebody types its first letter.
        animation.currentTime = 0.25 * time;
        animation.pause();
      }
      landing.set(id, animation);
      if (untrack(() => stay.begun)) hurry();
      return () => {
        animation.cancel();
        landing.delete(id);
        lanes.delete(id);
      };
    };
  }

  function type(key: string, time: number, press: number): void {
    stay.leaving = false;
    if (stay.over || time < deaf || key === " " || key === "\n") return;
    let drop = falling.find(({ id }) => id === target);
    if (!drop) {
      drop = falling.find(({ id, word }) => word.startsWith(key) && wayOf(id) >= 0);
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
    lanes.delete(id);
    release();
    change(drop, "taken");
    hurry();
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
      const now = [stay.caps ? m.lesson_caps() : text, word, next ? directions(layout, next) : ""].join(" ").trim();
      spoken = afresh(now, spoken);
    }, 500);
  }

  function finish(): void {
    if (stay.over) return;
    release();
    stay.over = true;
    const { strokes, lines: pieces, at } = rain;
    onfinish({
      language,
      layout: layout.id,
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
    const ending = setTimeout(finish, 1000 * seconds - before);
    return () => {
      before += performance.now() - since;
      clearInterval(pouring);
      clearTimeout(ending);
      for (const animation of landing.values()) if (animation.playState === "running") animation.pause();
    };
  });
</script>

<svelte:head><title>{name} - Battuta</title></svelte:head>
<svelte:window onkeydown={stay.onkeydown} onkeyup={stay.onkeyup} onbeforeunload={stay.onbeforeunload} />

<main class="battuta rain {ground}">
  <header>
    <button type="button" onclick={stay.leave}>{stay.label}</button>
    <Way {seconds} begun={stay.begun} paused={!stay.going} />
    <p class="count"><span class="number" bind:this={counter}><Count value={counted} /></span><span>{m.lesson_taken({ count: counted })}</span></p>
  </header>
  <h1 class="unseen">{name}</h1>

  {#if stay.leaving}<p class="ready notice">{m.lesson_leaving()}</p>
  {:else if stay.caps}<p class="ready notice">{m.lesson_caps()}</p>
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
    {#if lost > 0}<p class="count" style:--digits={String(lost).length}><Count value={lost} /><span>{m.lesson_fallen({ count: lost })}</span></p>{/if}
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
  <div class="unseen" aria-live="polite" aria-atomic="true">{spoken}</div>
  <Lost shown={stay.lost} />
</main>

<style>
  .rain {
    --at: 38vh;
    --tall: calc(103 * var(--d));

    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    height: var(--height);
    min-height: 11rem;
    position: relative;
  }

  /* The words come out from behind it. */
  header {
    position: relative;
    z-index: 4;
    display: grid;
    grid-template-columns: minmax(max-content, 1fr) minmax(0, min(40rem, 44vw)) minmax(max-content, 1fr);
    gap: 2.5rem;
    align-items: center;
    min-height: 4.5rem;
    padding: 0 var(--margin);
    background: var(--ground);
  }

  header button {
    min-height: var(--finger);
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
    text-wrap: balance;
  }

  /* The words go on falling behind it. */
  .notice {
    inset-inline: 0;
    justify-self: center;
    width: fit-content;
    max-width: calc(100% - 4 * var(--margin));
    padding: 0.4em 1.25em;
    color: var(--on-done);
    font-size: max(1.375rem, calc(32 * var(--d)));
  }

  .notice::before {
    position: absolute;
    z-index: -1;
    inset: 0;
    background: var(--done);
    content: "";
    transform: skewX(var(--lean));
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

  /* `Count` keeps the room of three digits: those that are not there would push it from the margin. */
  .earth .count {
    transform: translateX(calc((var(--digits) - 3) * 1.8rem));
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

    /* The words taken fly to it, so the number says enough. */
    .count > span:not(.number) {
      display: none;
    }
  }

  /* A window that a large zoom has made very low: the ground stays in it, and so do the words. */
  @media (max-height: 20rem) {
    header {
      min-height: 2.75rem;
    }

    .earth {
      height: 1.75rem;
    }

    .ready {
      font-size: 1.125rem;
      line-height: 1.2;
    }
  }

  /* Without colours of its own a word would have no edge. */
  @media (forced-colors: active) {
    .falling span::before {
      border: 1px solid;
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
