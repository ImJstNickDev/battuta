<script lang="ts">
  import { directions } from "../data/keyboard";
  import type { Learner } from "../data/learner";
  import { interval, number } from "../data/words";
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
  const minutes = $derived(learner.plan.reduce((sum, [time]) => sum + time, 0));

  const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

  function describe(character: string): string {
    const today = learner.today.includes(character) ? ", da allenare oggi" : "";
    const known = learner.letters.get(character);
    if (!known) return `${character}, non ancora incontrata${today}`;
    return `${character}, ${interval(known.time)}, almeno ${number(known.sure * 100)} giuste su 100${today}`;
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

<main class="lines home">
  <Header />

  <section class="session" aria-label="La sessione di oggi">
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

  <Keyboard
    learner={drawn}
    {describe}
    marked={chosen === undefined ? learner.today : [chosen]}
    onchoose={(character) => (chosen = character)}
  />

  <footer>
    <p class="small soft">
      Ogni linea è un dito. Più è spessa, più quel dito è veloce. Più una lettera è marcata, più puoi contarci.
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

  .session,
  footer {
    display: grid;
    grid-template-columns: 25fr 41.7fr 33.3fr;
  }

  .session {
    column-gap: 1.5rem;
    padding-top: 1.25rem;
  }

  .message {
    grid-column: span 2;
    min-height: 4.25rem;
  }

  footer {
    align-items: center;
    padding: 0.5rem 0 1.75rem;
  }

  footer > :first-child {
    max-width: 18rem;
    padding-right: 1rem;
  }

  .week {
    padding-left: 2.5rem;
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

    .session,
    footer {
      grid-template-columns: minmax(0, 1fr);
      gap: 1rem;
    }

    .session {
      margin-bottom: 1.75rem;
    }

    footer {
      padding-top: 1.75rem;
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
</style>
