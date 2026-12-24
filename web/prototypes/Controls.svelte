<script lang="ts">
  import { view } from "./view.svelte";

  const { hastyped }: { hastyped: boolean } = $props();
</script>

<!-- A tool to look around, not part of either design: hence the system look. -->
<form class="controls" aria-label="Comandi del prototipo">
  <label>
    Direzione
    <select bind:value={view.direction}>
      <option value="inks">Due inchiostri</option>
      <option value="lines">Linee</option>
    </select>
  </label>
  <label>
    Pagina
    <select bind:value={view.screen}>
      <option value="home">Home</option>
      <option value="session">Sessione</option>
      <option value="results">Risultati</option>
    </select>
  </label>
  <label>
    Dati
    <select bind:value={view.stage}>
      <option value="first">Primo giorno (simulato)</option>
      <option value="twentieth">Ventesimo giorno (simulato)</option>
      <option value="finished">Corso finito (simulato)</option>
      <option value="yours" disabled={!hastyped}>I tuoi, dopo una pagina</option>
    </select>
  </label>
  <label>
    Tema
    <select bind:value={view.theme}>
      <option value="auto">Come il sistema</option>
      <option value="light">Chiaro</option>
      <option value="dark">Scuro</option>
    </select>
  </label>
  {#if view.direction === "inks"}
    <label>
      Alfabeto
      <select bind:value={view.face}>
        <option value="inconsolata">Inconsolata</option>
        <option value="anybody">Anybody</option>
      </select>
    </label>
  {/if}
  <p>F9 nasconde questa barra</p>
</form>

<style>
  .controls {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    align-items: center;
    padding: 0 0.75rem;
    background: light-dark(#ffffff, #000000);
    color: light-dark(#000000, #ffffff);
    font:
      0.8125rem/1.4 system-ui,
      sans-serif;
  }

  label {
    display: flex;
    gap: 0.375rem;
    align-items: center;
  }

  select {
    max-width: 12rem;
    font: inherit;
  }

  p {
    margin-left: auto;
  }

  @media (max-width: 700px) {
    p {
      display: none;
    }
  }
</style>
