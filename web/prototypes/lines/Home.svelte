<script lang="ts">
  import { directions } from "../data/keyboard";
  import type { Learner } from "../data/learner";
  import { capital, compared, number } from "../data/words";
  import Header from "./Header.svelte";
  import Keyboard from "./Keyboard.svelte";
  import "./theme.css";

  interface Props {
    learner: Learner;
    /** What the lines show: for a moment, still the state of before. */
    drawn: Learner;
    onstart: () => void;
  }

  const { learner, drawn, onstart }: Props = $props();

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
    if (!known) return `${character}, non ancora incontrata${soon}`;
    const share = number(known.sure * 100);
    return `${character}, ${compared(known.time, learner.pace)}, almeno ${share} giuste su 100${soon}`;
  }

  function onkeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.target instanceof Element && event.target.closest("form, header, footer")) return;
    if (event.key === " ") {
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
      <h1>{chosen}: {compared(letter.time, learner.pace)}.</h1>
      <p class="soft">
        {capital(directions(chosen))}. Almeno {number(letter.sure * 100)} giuste su 100 al primo
        colpo{#if letter.instead}; al suo posto ti scappa la {letter.instead}{/if}.
      </p>
    {:else}
      <h1>{chosen}: non l’hai ancora incontrata.</h1>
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
      Ogni linea è un dito: più è spessa, più quel dito è veloce.
      {#if learner.letters.size < 21}I punti sono i tasti che devi ancora incontrare.{/if}
    </p>
    <button type="button" class="space" onclick={onstart}>
      <span>Spazio per cominciare</span><span class="time">12 minuti</span>
    </button>
    <p class="keyboard">Per allenarti serve una tastiera vera: riprendi dal computer.</p>
    <p class="small soft week">{learner.week}</p>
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
    max-width: 19rem;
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
      margin-bottom: 1.75rem;
    }

    footer {
      padding-top: 1.75rem;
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
</style>
