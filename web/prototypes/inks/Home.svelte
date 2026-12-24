<script lang="ts">
  import { cubicOut } from "svelte/easing";
  import { prefersReducedMotion, Tween } from "svelte/motion";
  import { MediaQuery } from "svelte/reactivity";
  import { untrack } from "svelte";
  import { directions, fingerOf } from "../data/keyboard";
  import type { Learner } from "../data/learner";
  import { called, capital, number, timing } from "../data/words";
  import { type Block, blend, compose, GAP, outlines, type Slot } from "./alphabet";
  import Header from "./Header.svelte";
  import Keys from "./Keys.svelte";
  import { HEIGHT } from "./letters";
  import "./theme.css";

  interface Props {
    learner: Learner;
    /** What the alphabet shows: for a moment, still the state of before. */
    drawn: Learner;
    onstart: () => void;
    /** Back to the page of today, once it is typed. */
    onreview: () => void;
  }

  const { learner, drawn, onstart, onreview }: Props = $props();

  let width = $state(0);
  let height = $state(0);
  let headline = $state(0);
  let chosen = $state<Slot>();

  /** The page scrolls there: the same limit is in the styles. */
  const phone = new MediaQuery("max-width: 700px");
  const block = $derived(
    width > 0
      ? compose(drawn, width, phone.current ? undefined : height - headline)
      : { size: 0, rows: [] },
  );
  /** Only news about the learner is worth a movement: a resized window is not. */
  const shown = new Tween<Block>(
    untrack(() => block),
    { duration: 900, easing: cubicOut, interpolate: blend },
  );
  let last = untrack(() => drawn);
  $effect(() => {
    const still = last === drawn || prefersReducedMotion.current;
    last = drawn;
    void shown.set(block, still ? { duration: 0 } : {});
  });

  const finger = $derived(
    learner.today.length === 1 && learner.today[0]?.length === 1
      ? `${capital(directions(learner.today[0]))}. `
      : "",
  );
  /** What the small keyboard points out. */
  const pointed = $derived(Array.from(chosen ? chosen.name : learner.today.join("")));

  function describe({ name, letter, today }: Slot): string {
    const soon = today ? ", da allenare oggi" : "";
    if (!letter) return `${called(name)}, non ancora incontrata${soon}`;
    const share = number(letter.sure * 100);
    return `${called(name)}, ${timing(letter.time, learner.pace)}, circa ${share} giuste su 100${soon}`;
  }

  function onkeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.target instanceof Element && event.target.closest("form, header, footer")) return;
    if (event.key === " ") {
      if (learner.done) return;
      event.preventDefault();
      onstart();
    } else if (event.key === "Escape") {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    } else if (event.key.length === 1) {
      const character = event.key.toLowerCase();
      document.querySelector<HTMLElement>(`[data-letter="${CSS.escape(character)}"]`)?.focus();
    }
  }
</script>

<svelte:window {onkeydown} />

<main class="inks home">
  <Header {learner} />

  <div class="room" bind:clientWidth={width} bind:clientHeight={height}>
    <div class="message" bind:offsetHeight={headline}>
      <div aria-live="polite">
        {#if chosen === undefined}
          <h1>{learner.headline}</h1>
          <p class="soft">{finger}{learner.detail}</p>
        {:else if !chosen.letter}
          <h1>{capital(called(chosen.name))}: non l’hai ancora incontrata.</h1>
          <p class="soft">{capital(directions(chosen.name))}.</p>
        {:else}
          <h1>
            {capital(called(chosen.name))}{chosen.letter.time === undefined ? ":" : ""}
            {timing(chosen.letter.time, learner.pace)}.
          </h1>
          {#if chosen.name.length > 1}
            <p class="soft">
              Prima {directions(chosen.name.charAt(0))}; poi {directions(chosen.name.charAt(1))}.
            </p>
          {:else}
            <p class="soft">
              {capital(directions(chosen.name))}. Circa {number(chosen.letter.sure * 100)} giuste su
              100 al primo colpo{#if chosen.letter.instead}; al suo posto ti scappa la {chosen.letter
                  .instead}{/if}.
            </p>
          {/if}
        {/if}
      </div>
      <div class="where" class:idle={pointed.length === 0}>
        <Keys marked={pointed} small again={chosen ? chosen.today === "again" : learner.letters.size > 0} />
      </div>
    </div>

    <div class="measured">
    <ol
      class="alphabet"
      aria-label="Il tuo alfabeto"
      style:font-size="{shown.current.size}px"
      style:row-gap="{GAP / 1000}em"
    >
      {#each shown.current.rows as row, index (index)}
        <li>
          <ol>
            {#each row as slot (slot.name)}
              <li>
                <button
                  type="button"
                  tabindex="-1"
                  data-letter={slot.name}
                  class={slot.today}
                  aria-label={describe(slot)}
                  onpointerenter={() => (chosen = slot)}
                  onpointerleave={() => (chosen = undefined)}
                  onfocus={() => (chosen = slot)}
                  onblur={() => (chosen = undefined)}
                  ><svg
                    viewBox="0 0 {slot.width} {HEIGHT}"
                    style:width="{slot.width / 1000}em"
                    style:height="{HEIGHT / 1000}em"
                    >{#each outlines(slot) as { x, d }, part (part)}<path
                        {d}
                        transform="translate({x})"
                      />{/each}</svg
                  >{#if slot.today === "new"}<span class="finger" class:above={/[gjpqy]/.test(slot.name)}
                      >{fingerOf(slot.name)}</span
                    >{/if}</button
                >
              </li>
            {/each}
          </ol>
        </li>
      {/each}
    </ol>
    {#if learner.before}
      <p class="past small soft">{capital(learner.before.when)} arrivava fin qui.</p>
    {/if}
    </div>
  </div>

  <footer class="keyboard-columns">
    <p class="small soft">
      {#if learner.letters.size === 0}
        Questo è il tuo alfabeto: ogni lettera prende forma mentre la impari.
      {:else}
        Più una lettera è larga, più tempo ti prende; più è nera, meno la sbagli.
      {/if}
      <span class="typed">Premi un tasto per vedere la sua lettera.</span>
    </p>
    {#if learner.done}
      <p class="after">
        <button type="button" class="action" onclick={onreview}>Rivedi la pagina di oggi</button>
        <button type="button" class="action typed" onclick={onstart}>Ancora una pagina</button>
      </p>
    {:else}
      <button type="button" class="space typed" onclick={onstart}>
        <span>Spazio per cominciare</span><span class="time">12 minuti</span>
      </button>
      <p class="keyboard">Per allenarti serve una tastiera vera: riprendi dal computer.</p>
    {/if}
    <p class="small soft week">{learner.week[0]} {learner.road}</p>
  </footer>
</main>

<style>
  .home {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    /* The alphabet is measured on this column: it must never stretch it. */
    grid-template-columns: minmax(0, 1fr);
    height: var(--height);
    min-height: 30rem;
  }

  .room {
    display: grid;
    align-content: center;
    margin: 0.75rem 0 1.5rem;
  }

  /* It stands on the alphabet, which its words are about. */
  .message {
    display: grid;
    grid-template-columns: minmax(0, 1fr) clamp(16rem, 28vw, 30rem);
    gap: 3rem;
    align-items: end;
    padding-bottom: clamp(1rem, 3svh, 2rem);
  }

  .idle {
    visibility: hidden;
  }

  .measured {
    position: relative;
  }

  /* A scale on the right: where the longest row used to end. */
  .past {
    display: grid;
    position: absolute;
    inset: 0 0 0 auto;
    align-content: end;
    padding-right: 0.625rem;
    border-right: 2px solid var(--line);
    pointer-events: none;
  }

  .alphabet {
    display: grid;
    /* The stems of the first letters stand under the first word. */
    margin: 0 -0.02em;
    line-height: 0;
  }

  /* A shorter row ends before: it took less time. */
  .alphabet ol {
    display: flex;
  }

  button[data-letter] {
    display: block;
    position: relative;
    isolation: isolate;
  }

  .alphabet svg {
    display: block;
    fill: currentColor;
  }

  /* On a block of ink: to be typed today. Red is for what has to be typed again. */
  .new,
  .again {
    color: var(--paper);
  }

  .new::before,
  .again::before {
    position: absolute;
    z-index: -1;
    /* A strip of paper stays between two blocks. */
    inset: -0.026em 0.012em;
    background: var(--ink);
    content: "";
  }

  .again::before {
    background: var(--red);
  }

  /* Whose key it is, where no part of the letter goes. */
  .finger {
    position: absolute;
    inset: auto 0 4%;
    font-size: 0.875rem;
    line-height: 1;
    text-align: center;
  }

  .finger.above {
    inset: 0.75rem 0 auto;
  }

  button[data-letter]:hover::after,
  button[data-letter]:focus-visible::after {
    position: absolute;
    inset: auto 0.02em -0.035em;
    height: 0.022em;
    background: var(--ink);
    content: "";
  }

  button[data-letter]:focus-visible {
    outline: none;
  }

  footer {
    align-items: center;
    padding-bottom: 1.75rem;
  }

  footer > :first-child {
    max-width: 21rem;
    padding-right: 1.5rem;
  }

  .space {
    display: flex;
    gap: 1.25rem;
    justify-content: center;
    align-items: center;
  }

  .time {
    font-weight: 400;
  }

  .after {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 2.5rem;
    justify-content: center;
  }

  .week {
    padding-left: 1.5rem;
  }

  .keyboard {
    display: none;
  }

  @media (max-width: 700px) {
    .home {
      height: auto;
      grid-template-rows: none;
      align-content: start;
    }

    .week {
      padding-left: 0;
    }

    .message {
      grid-template-columns: minmax(0, 1fr);
    }

    .where {
      display: none;
    }

    /* The letters are too small to leave room below them. */
    .past {
      bottom: -1.5rem;
    }

    footer {
      margin-top: 1.5rem;
    }

    .after {
      justify-content: start;
    }
  }

  /* A touch screen: whoever zooms on a computer still gets the button. */
  @media (hover: none) and (pointer: coarse) {
    .typed {
      display: none;
    }

    .keyboard {
      display: block;
      font-weight: 600;
    }
  }

  @media (forced-colors: active) {
    .again {
      color: HighlightText;
    }
  }
</style>
