<script lang="ts">
  import { directions } from "../data/keyboard";
  import type { Learner } from "../data/learner";
  import { called, capital, number, timing } from "../data/words";
  import Header from "./Header.svelte";
  import Keyboard from "./Keyboard.svelte";
  import "./theme.css";

  interface Props {
    learner: Learner;
    /** What the lines show: for a moment, still the state of before. */
    drawn: Learner;
    onstart: () => void;
    /** Back to the page of today, once it is typed. */
    onreview: () => void;
  }

  const { learner, drawn, onstart, onreview }: Props = $props();

  let chosen = $state<string>();
  const letter = $derived(chosen === undefined ? undefined : learner.letters.get(chosen));
  /** A pair is shown by its two keys. */
  const today = $derived(learner.today.flatMap((name) => Array.from(name)));
  const finger = $derived(
    today.length === 1 && today[0] ? `${capital(directions(today[0]))}. ` : "",
  );

  function describe(character: string): string {
    const soon = today.includes(character) ? ", da allenare oggi" : "";
    const known = learner.letters.get(character);
    if (!known) return `${called(character)}, non ancora incontrata${soon}`;
    const share = number(known.sure * 100);
    return `${called(character)}, ${timing(known.time, learner.pace)}, circa ${share} giuste su 100${soon}`;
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

<main class="lines home">
  <Header />

  <div class="message" aria-live="polite">
    {#if chosen === undefined}
      <h1>{learner.headline}</h1>
      <p class="soft">{finger}{learner.detail}</p>
    {:else if letter}
      <h1>
        {capital(called(chosen))}{letter.time === undefined ? ":" : ""}
        {timing(letter.time, learner.pace)}.
      </h1>
      <p class="soft">
        {capital(directions(chosen))}. Circa {number(letter.sure * 100)} giuste su 100 al primo
        colpo{#if letter.instead}; al suo posto ti scappa la {letter.instead}{/if}.
      </p>
    {:else}
      <h1>{capital(called(chosen))}: non l’hai ancora incontrata.</h1>
      <p class="soft">{capital(directions(chosen))}.</p>
    {/if}
  </div>

  <Keyboard
    learner={drawn}
    {describe}
    marked={chosen === undefined ? today : [chosen]}
    onchoose={(character) => (chosen = character)}
  />

  <footer class="keyboard-columns">
    <p class="small soft">
      {#if learner.letters.size === 0}
        Ogni linea porta ai tasti di un dito. I punti sono quelli che incontrerai più avanti.
      {:else}
        Più una linea è spessa, più tempo ci perdi; più una lettera è nera, meno la sbagli.
      {/if}
      <span class="typed">Premi un tasto per vedere la sua.</span>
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
    grid-template-rows: auto auto minmax(0, 1fr) auto;
    grid-template-columns: minmax(0, 1fr);
    height: var(--height);
    min-height: 30rem;
  }

  .message {
    min-height: 4.25rem;
    padding-top: 1rem;
  }

  footer {
    padding-top: 0.75rem;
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

  @media (max-width: 780px) {
    .home {
      height: auto;
      grid-template-rows: none;
      align-content: start;
    }

    .message {
      margin-bottom: 1.75rem;
    }

    footer {
      padding-top: 1.75rem;
    }

    .after {
      justify-content: start;
    }

    .week {
      padding-left: 0;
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
</style>
