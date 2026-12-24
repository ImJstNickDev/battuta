<script lang="ts">
  import { getInfo } from "../api/client";
  import { m } from "../paraglide/messages";
  import { getLocale, isLocale, locales, setLocale } from "../paraglide/runtime";
  import TypingField from "./TypingField.svelte";

  // Interface and practice language are separate settings: this text stays
  // Italian whatever the interface speaks.
  const TEXT = "Perché il gatto dorme già così tanto? Sarà l'età, o forse è più furbo di noi.";

  const info = getInfo();
  let mistakes = $state<number | null>(null);

  function languageName(locale: string): string {
    return new Intl.DisplayNames([locale], { type: "language" }).of(locale) ?? locale;
  }

  function changeLanguage(event: Event & { currentTarget: HTMLSelectElement }): void {
    const { value } = event.currentTarget;
    if (isLocale(value)) void setLocale(value);
  }
</script>

<main>
  <header>
    <h1>Battuta</h1>
    <p>{m.app_purpose()}</p>
  </header>

  {#if mistakes === null}
    <TypingField text={TEXT} lang="it" onfinish={(count) => (mistakes = count)} />
  {:else}
    <!-- The button must not take the focus: one space too many would press it. -->
    <p role="status" tabindex="-1" {@attach (result) => result.focus()}>
      {m.typing_done({ errors: mistakes })}
    </p>
    <button type="button" onclick={() => (mistakes = null)}>{m.typing_again()}</button>
  {/if}

  <footer>
    <p>{m.app_status()}</p>
    <p>
      {#await info then { version }}
        {m.server_version({ version })}
      {:catch}
        {m.server_unreachable()}
      {/await}
    </p>
    <label>
      {m.language()}
      <select value={getLocale()} onchange={changeLanguage}>
        {#each locales as locale (locale)}
          <option value={locale} lang={locale}>{languageName(locale)}</option>
        {/each}
      </select>
    </label>
  </footer>
</main>

<style>
  main {
    display: grid;
    gap: 3rem;
    max-width: 60rem;
    margin: 0 auto;
    padding: 4rem 1.5rem;
  }

  h1,
  p {
    margin: 0;
  }

  [role="status"]:focus {
    outline: none;
  }

  header,
  footer {
    display: grid;
    gap: 0.5rem;
    justify-items: start;
    max-width: 60ch;
  }

  button {
    justify-self: start;
    padding: 0.5rem 1rem;
    font: inherit;
  }

  select {
    font: inherit;
  }
</style>
