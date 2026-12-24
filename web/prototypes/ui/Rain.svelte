<script lang="ts">
  import { untrack } from "svelte";
  import { listen } from "../../src/engine/input";
  import type { Stop } from "../data/course";
  import type { Score } from "../data/score";
  import { calm, LEAN, pop } from "./stairs";
  import Way from "./Way.svelte";
  import "./theme.css";

  interface Props {
    stop: Stop;
    ground: string;
    /** Milliseconds between two keys, as a rule: the rain falls as fast as you can type. */
    pace: number;
    onfinish: (score: Score) => void;
    onleave: () => void;
  }

  const { stop, ground, pace, onfinish, onleave }: Props = $props();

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

  let field: HTMLElement;
  let counter: HTMLElement;
  let drops = $state.raw<readonly Drop[]>([]);
  /** The word being typed, and how many of its letters are done. */
  let target = $state<number>();
  let typed = $state(0);
  /** The words that did not touch the ground, once they have flown up to be counted. */
  let counted = $state(0);
  let begun = $state(false);

  let opening = 0;
  let order = 0;
  let taken = 0;
  let lost = $state(0);
  let right = 0;
  let wrong = 0;
  // svelte-ignore state_referenced_locally
  let rhythm = pace;
  let last = 0;
  /** The fall of every word in the air. */
  const landing = new Map<number, Animation>();
  /** Keys meant for a word that has just touched the ground. */
  let deaf = 0;

  const falling = $derived(drops.filter(({ fate }) => fate === "falling"));

  function change(drop: Drop, fate: Drop["fate"], deep = drop.deep): void {
    if (target === drop.id) [target, typed] = [undefined, 0];
    drops = [...drops.filter(({ id }) => id !== drop.id), { ...drop, fate, deep }];
  }

  /** The ground holds two words in every place: then the older one leaves. */
  function sink(drop: Drop): void {
    const lying = drops.filter(({ fate, column }) => fate === "lost" && column === drop.column);
    const [older, newer = older] = lying;
    if (lying.length > 1) drops = drops.filter(({ id }) => id !== older?.id);
    change(drop, "lost", newer ? !newer.deep : drop.deep);
    lost += 1;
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
    const waiting = [...stop.lines.slice(order % stop.lines.length), ...stop.lines];
    const initials = new Set(falling.map(({ word }) => word[0]));
    return waiting.find((word) => !initials.has(word[0])) ?? waiting[0] ?? "";
  }

  /** From three words in the air to five, each with the time to type all of them, and less and less to spare. */
  function pour(): void {
    const share = (performance.now() - opening) / (1000 * SECONDS);
    if (falling.length >= Math.round(3 + 2 * share)) return;
    const word = choose();
    const waiting = falling.reduce((sum, drop) => sum + drop.word.length, word.length);
    const time = Math.max(2400, (2.4 - share) * rhythm * waiting);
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
      const height = field.clientHeight;
      const room = field.clientWidth - element.offsetWidth - LEAN * height;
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
      landing.set(id, animation);
      return () => {
        animation.cancel();
        landing.delete(id);
      };
    };
  }

  function type(character: string, time: number): void {
    if (!begun || time < deaf || character === " ") return;
    let drop = falling.find(({ id }) => id === target);
    if (!drop) {
      drop = falling.find(({ word }) => word.startsWith(character));
      [target, typed] = [drop?.id, 0];
    }
    if (character !== drop?.word[typed]) {
      wrong += 1;
      return;
    }
    if (typed > 0) rhythm += (Math.min(time - last, 3 * rhythm) - rhythm) / 8;
    last = time;
    right += 1;
    typed += 1;
    if (typed < drop.word.length) return;
    taken += 1;
    landing.get(drop.id)?.pause();
    change(drop, "taken");
    fly(drop.id, field.querySelector(`[data-drop="${drop.id}"] > span`));
  }

  function start(input: HTMLTextAreaElement) {
    let pouring: ReturnType<typeof setInterval> | undefined;
    const reading = setTimeout(() => {
      begun = true;
      opening = performance.now();
      pour();
      pouring = setInterval(pour, 400);
    }, 1200);
    const ending = setTimeout(
      () =>
        onfinish({
          accuracy: Math.floor((100 * right) / Math.max(1, right + wrong)),
          speed: Math.round(right + wrong),
          points: right,
          typed: right + wrong,
          advice: "",
          words: { taken, all: taken + lost },
        }),
      1200 + SECONDS * 1000,
    );
    const silence = listen(input, {
      type,
      erase: () => ([target, typed] = [undefined, 0]),
      eraseWord: () => ([target, typed] = [undefined, 0]),
    });
    input.focus({ preventScroll: true });
    return () => {
      clearTimeout(reading);
      clearInterval(pouring);
      clearTimeout(ending);
      silence();
    };
  }
</script>

<main class="battuta rain {ground}">
  <header>
    <button type="button" onclick={onleave}>Esc per uscire</button>
    <Way seconds={SECONDS} {begun} />
    <p class="count"><b bind:this={counter} {@attach (number) => pop(number, counted)}>{counted}</b> <span>{counted === 1 ? "parola" : "parole"}<br />{counted === 1 ? "presa" : "prese"}</span></p>
  </header>
  <h1 class="unseen">{stop.name}</h1>

  {#if !begun}<p class="ready">Scrivi le parole prima che tocchino terra</p>{/if}
  <div class="sky-above" lang="it" bind:this={field}>
    {#each drops as drop (drop.id)}
      <!-- Apart from the rest of the word: only another number would start another fall. -->
      {@const id = drop.id}
      {@const done = id === target ? typed : 0}
      <p class="drop {drop.fate}" class:target={id === target} class:deep={drop.deep} data-drop={id} {@attach fall(id)}>
        <span><i>{drop.word.slice(0, done)}</i>{#if id === target}<b class="ball"></b>{/if}{drop.word.slice(done)}</span>
      </p>
    {/each}
  </div>
  <div class="earth">
    {#if lost > 0}<p class="count"><b {@attach (number) => pop(number, lost)}>{lost}</b> <span>{lost === 1 ? "parola" : "parole"}<br />{lost === 1 ? "persa" : "perse"}</span></p>{/if}
  </div>

  <textarea
    aria-label="Scrivi le parole che cadono"
    autocapitalize="off"
    autocomplete="off"
    autocorrect="off"
    spellcheck="false"
    {@attach start}
  ></textarea>
  <p class="lost-focus">Clicca qui per continuare</p>
</main>

<style>
  .rain {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    height: var(--height);
    min-height: 26rem;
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

  .count {
    display: flex;
    gap: 0.625rem;
    justify-content: end;
    align-items: center;
    line-height: 1.15;
  }

  .count b {
    /* Two digits: the line beside it does not move when the second comes. */
    min-width: 1.2em;
    text-align: right;
    font-size: 3.25rem;
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1;
    transform-origin: 100% 50%;
  }

  .sky-above {
    position: relative;
    margin: 0 var(--margin);
  }

  .ready {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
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

  /* It stands above the next letter. */
  .ball {
    position: absolute;
    bottom: 100%;
    width: 0.8em;
    height: 0.8em;
    margin-left: -0.12em;
    border-radius: 50%;
    background: var(--you);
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

  .earth b {
    min-width: 0;
    transform-origin: 0 50%;
  }

  textarea {
    position: absolute;
    inset: auto 0 0;
    height: 80%;
    opacity: 0;
    resize: none;
  }

  .lost-focus {
    position: absolute;
    z-index: 6;
    inset: 4.5rem 0 0;
    display: grid;
    place-content: center;
    background: color-mix(in srgb, var(--ground), transparent 10%);
    font-size: 1.625rem;
    font-weight: 700;
    pointer-events: none;
  }

  textarea:focus + .lost-focus {
    visibility: hidden;
  }

  @media (max-width: 860px) {
    header {
      grid-template-columns: auto minmax(0, 1fr) auto;
      gap: 1rem;
    }

    .count span {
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
