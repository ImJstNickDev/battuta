<script lang="ts">
  import { listen } from "../../src/engine/input";
  import type { Stop } from "../data/course";
  import type { Score } from "../data/score";
  import { LEAN, pop } from "./stairs";
  import Upright from "./Upright.svelte";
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
  }

  let field: HTMLElement;
  let drops = $state.raw<readonly Drop[]>([]);
  /** The word being typed, and how many of its letters are done. */
  let target = $state<number>();
  let typed = $state(0);
  /** The words that did not touch the ground alive: they lie on it. */
  let taken = $state.raw<readonly string[]>([]);
  let begun = $state(false);

  let opening = 0;
  let order = 0;
  let lost = 0;
  let right = 0;
  let wrong = 0;
  let letters = 0;
  // svelte-ignore state_referenced_locally
  let rhythm = pace;
  let last = 0;
  /** Keys meant for a word that has just touched the ground. */
  let deaf = 0;

  const falling = $derived(drops.filter(({ fate }) => fate === "falling"));

  function change(id: number, fate: Drop["fate"]): void {
    drops = drops.map((drop) => (drop.id === id ? { ...drop, fate } : drop));
    if (target === id) [target, typed] = [undefined, 0];
    // It stays a moment longer to show how it went.
    setTimeout(() => (drops = drops.filter((drop) => drop.id !== id)), 420);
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
    drops = [...drops, { id: order, word, column: COLUMNS[order % COLUMNS.length] ?? 0, time, fate: "falling" }];
    order += 1;
  }

  /** Down along the slope of the keys. The browser moves it: no work for each frame. */
  function fall(drop: Drop) {
    return (element: HTMLElement) => {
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
        lost += 1;
        if (target === drop.id) deaf = performance.now() + 500;
        change(drop.id, "lost");
      };
      return () => animation.cancel();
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
    letters += drop.word.length;
    taken = [...taken, drop.word];
    change(drop.id, "taken");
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
          points: letters,
          advice: "",
          words: { taken: taken.length, all: taken.length + lost },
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
    <p class="count"><b {@attach (number) => pop(number, taken.length)}>{taken.length}</b> <span>{taken.length === 1 ? "parola" : "parole"}<br />{taken.length === 1 ? "presa" : "prese"}</span></p>
  </header>
  <h1 class="unseen">{stop.name}</h1>

  {#if !begun}<p class="ready">Scrivi le parole prima che tocchino terra</p>{/if}
  <div class="sky-above" lang="it" bind:this={field}>
    {#each drops as drop (drop.id)}
      {@const done = drop.id === target ? typed : drop.fate === "taken" ? drop.word.length : 0}
      <p class="drop {drop.fate}" class:target={drop.id === target} {@attach fall(drop)}>
        <span><i>{drop.word.slice(0, done)}</i>{#if drop.id === target}<b class="ball"></b>{/if}{drop.word.slice(done)}</span>
      </p>
    {/each}
  </div>
  <div class="earth" lang="it">
    {#each taken as word, index (index)}<span><Upright text={word} /></span>{/each}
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

  header {
    z-index: 2;
    display: grid;
    grid-template-columns: minmax(max-content, 1fr) minmax(0, 40rem) minmax(max-content, 1fr);
    gap: 2.5rem;
    align-items: center;
    min-height: 4.5rem;
    padding: 0 var(--margin);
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
  }

  /* The words come out from under its upper edge. */
  .sky-above {
    position: relative;
    margin: 0 var(--margin);
    clip-path: inset(0 -100vw -100vh);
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
    font-size: max(1.75rem, calc(42 * var(--d)));
    font-kerning: none;
    line-height: 1;
    will-change: transform;
  }

  /* The way it has come. */
  .drop::before {
    position: absolute;
    bottom: 100%;
    left: calc(50% - 0.0625em);
    width: 0.125em;
    height: 100vh;
    background: var(--later);
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
    content: "";
  }

  .drop:not(.falling)::before {
    opacity: 0;
    transition: opacity 200ms;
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

  /* The ink follows the letters, as in a lesson. */
  .drop i {
    position: relative;
    display: inline-block;
    color: var(--on-done);
    font-style: normal;
  }

  .drop i:not(:empty)::before {
    position: absolute;
    z-index: -1;
    inset: -0.36em 0 -0.44em -0.7em;
    background: var(--done);
    transform: skewX(var(--lean));
    content: "";
  }

  .target {
    z-index: 1;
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

  .taken i:not(:empty)::before {
    right: -0.7em;
  }

  .taken span {
    animation: take 420ms cubic-bezier(0.3, 0, 0.6, 1) forwards;
  }

  .taken span::before {
    background: var(--done);
  }

  @keyframes take {
    30% {
      transform: scale(1.14);
    }

    100% {
      opacity: 0;
      transform: scale(0.7);
    }
  }

  .drop.lost span {
    color: var(--ink);
    animation: sink 420ms ease-in forwards;
  }

  .drop.lost span::before {
    background: var(--later);
  }

  @keyframes sink {
    to {
      opacity: 0;
      transform: translateY(2.5rem);
    }
  }

  /* What is done lies on the ground, in ink. */
  .earth {
    z-index: 1;
    display: flex;
    flex-wrap: wrap-reverse;
    gap: 4px;
    align-content: end;
    height: calc(88 * var(--d));
    padding: 0 var(--margin);
    background: var(--later);
  }

  .earth span {
    height: fit-content;
    padding: 0.2em 0.6em 0.3em;
    background: var(--done);
    color: var(--on-done);
    font-size: max(1rem, calc(20 * var(--d)));
    font-weight: 600;
    line-height: 1.2;
    transform: skewX(var(--lean));
    animation: land 260ms cubic-bezier(0.5, 0, 1, 0.7);
  }

  @keyframes land {
    from {
      transform: translateY(-9rem) skewX(var(--lean));
    }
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
    z-index: 3;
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
      grid-template-columns: auto minmax(0, 1fr);
      gap: 1rem;
    }

    .count {
      display: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ball,
    .earth span {
      animation: none;
    }
  }
</style>
