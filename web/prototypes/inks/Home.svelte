<script lang="ts">
  import { directions } from "../data/keyboard";
  import type { Learner } from "../data/learner";
  import { interval, number } from "../data/words";
  import { view } from "../view.svelte";
  import { compose, LINE, type Slot, stretchOf } from "./alphabet";
  import Header from "./Header.svelte";
  import "./theme.css";

  interface Props {
    learner: Learner;
    /** What the alphabet shows: for a moment, still the state of before. */
    drawn: Learner;
    onstart: () => void;
  }

  const { learner, drawn, onstart }: Props = $props();

  let width = $state(0);
  let height = $state(0);
  let chosen = $state<string>();

  // On a phone the page scrolls, so only the width sets the size.
  const block = $derived(
    width > 0 ? compose(drawn, view.face, width, width < 700 ? Infinity : height) : undefined,
  );
  const minutes = $derived(learner.plan.reduce((sum, [time]) => sum + time, 0));
  const letter = $derived(chosen === undefined ? undefined : learner.letters.get(chosen));

  const today = ({ character }: Slot) => learner.today.includes(character);
  const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

  function describe({ character, letter: known }: Slot): string {
    const soon = learner.today.includes(character) ? ", da allenare oggi" : "";
    if (!known) return `${character}, non ancora incontrata${soon}`;
    const share = number(known.sure * 100);
    return `${character}, ${interval(known.time)}, almeno ${share} giuste su 100${soon}`;
  }

  function onkeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest("form, header, footer")) return;
    if (event.key === " ") {
      event.preventDefault();
      onstart();
    } else if (event.key === "Escape") {
      chosen = undefined;
    } else if (event.key.length === 1) {
      const character = event.key.toLowerCase();
      document.querySelector<HTMLElement>(`[data-letter="${CSS.escape(character)}"]`)?.focus();
    }
  }
</script>

<svelte:window {onkeydown} />

<main class="inks home">
  <Header {learner} />

  <section class="keyboard-columns session" aria-label="La sessione di oggi">
    <div class="message" aria-live="polite">
      {#if chosen === undefined}
        <h1>{learner.headline}</h1>
        <p class="soft">{learner.detail}</p>
      {:else if letter}
        <h1>{chosen}: {interval(letter.time)}. La tua media è {interval(learner.pace)}.</h1>
        <p class="soft">
          Almeno {number(letter.sure * 100)} giuste su 100 al primo colpo.
          {#if letter.instead}Al suo posto ti scappa la {letter.instead}.{/if}
          {capital(directions(chosen))}.
        </p>
      {:else}
        <h1>{chosen}: non l’hai ancora incontrata.</h1>
        <p class="soft">{capital(directions(chosen))}.</p>
      {/if}
    </div>
    <div>
      <h1>{minutes} minuti</h1>
      <p class="soft">
        {#each learner.plan as [time, what], index (what)}{index > 0 ? ", " : ""}{time} {what}{/each}
      </p>
    </div>
  </section>

  <div class="room" bind:clientWidth={width} bind:clientHeight={height}>
    {#if block}
      <ol
        class="alphabet"
        class:anybody={view.face === "anybody"}
        aria-label="Il tuo alfabeto"
        style:font-size="{block.size}px"
        style:line-height={LINE[view.face]}
      >
        {#each block.rows as row, index (index)}
          <li class="row">
            <ol>
              {#each row as slot (slot.character)}
                <li>
                  <button
                    type="button"
                    data-letter={slot.character}
                    class:today={today(slot)}
                    aria-label={describe(slot)}
                    style:width="{slot.width}em"
                    style:font-stretch="{stretchOf(slot, view.face, today(slot) ? 0.95 : undefined)}%"
                    style:font-weight={slot.weight}
                    onpointerenter={() => (chosen = slot.character)}
                    onpointerleave={() => (chosen = undefined)}
                    onfocus={() => (chosen = slot.character)}
                    onblur={() => (chosen = undefined)}><span>{slot.character}</span></button
                  >
                </li>
              {/each}
            </ol>
          </li>
        {/each}
      </ol>
    {/if}
  </div>

  <footer class="keyboard-columns">
    <p class="small soft">
      Più una lettera è larga, più tempo ti prende. Più è sottile, meno la conosci.
    </p>
    <button type="button" class="space" onclick={onstart}>Spazio per cominciare</button>
    <p class="keyboard">Per allenarti serve una tastiera vera: riprendi dal computer.</p>
    <p class="small soft week">{learner.week}</p>
  </footer>
</main>

<style>
  .home {
    display: grid;
    grid-template-rows: auto auto minmax(0, 1fr) auto;
    height: var(--height);
    min-height: 30rem;
  }

  .session {
    column-gap: 1.5rem;
    padding-top: 1.25rem;
  }

  .message {
    grid-column: span 2;
    /* The words change with the letter, the page does not move. */
    min-height: 4.25rem;
  }

  .room {
    display: grid;
    align-items: end;
    margin: 1.25rem 0 1.5rem;
  }

  .alphabet {
    font-family: "Inconsolata Wide", monospace;
    font-kerning: none;
    transition: font-size 0.9s cubic-bezier(0.2, 0.7, 0.1, 1);
  }

  .alphabet.anybody {
    font-family: Anybody, sans-serif;
  }

  .row ol {
    display: flex;
  }

  button[data-letter] {
    display: block;
    position: relative;
    isolation: isolate;
    line-height: inherit;
    white-space: nowrap;
    text-align: center;
    transition-duration: 0.9s;
    transition-property: width, font-stretch, font-weight;
    transition-timing-function: cubic-bezier(0.2, 0.7, 0.1, 1);
  }

  /* The slot of today's letter is full: a sign that does not need the colour. */
  .today[data-letter] {
    color: var(--paper);
  }

  .today[data-letter]::before {
    position: absolute;
    z-index: -1;
    inset: 0.03em 0 -0.07em;
    background: var(--red);
    content: "";
  }

  /* Wider than its slot by a hair, and still in the middle of it. */
  button[data-letter] span {
    display: flex;
    justify-content: center;
  }

  .anybody .today[data-letter]::before {
    inset: 0 0 -0.03em;
  }

  button[data-letter]:hover::after,
  button[data-letter]:focus-visible::after {
    position: absolute;
    inset: auto 0 -0.07em;
    height: 0.03em;
    background: currentColor;
    content: "";
  }

  footer {
    align-items: center;
    padding-bottom: 1.75rem;
  }

  footer > :first-child {
    max-width: 17rem;
    padding-right: 1.5rem;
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

    .message {
      grid-column: auto;
    }

    .week {
      padding-left: 0;
    }

  }

  /* A touch screen: whoever zooms on a computer still gets the button. */
  @media (hover: none) and (pointer: coarse) {
    .space {
      display: none;
    }

    .keyboard {
      display: block;
      font-weight: 600;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .alphabet,
    button[data-letter] {
      transition: none;
    }
  }

  @media (forced-colors: active) {
    .today[data-letter] {
      color: HighlightText;
    }
  }
</style>
