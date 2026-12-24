<script lang="ts">
  import { view } from "./view.svelte";

  const { onday }: { onday: (day: typeof view.day) => void } = $props();
</script>

<!-- A tool to look around, not part of the design: hence the system look. -->
<form class="controls" aria-label="Comandi del prototipo">
  <label>
    Studente simulato
    <select bind:value={view.day} onchange={() => onday(view.day)}>
      <option value="first">Primo giorno</option>
      <option value="twentieth">Ventesimo giorno</option>
      <option value="challenge">Giorno della sfida</option>
      <option value="finished">Corso finito</option>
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
  <p>F9 nasconde questa barra</p>
</form>

<style>
  .controls {
    display: flex;
    gap: 0.25rem 1rem;
    align-items: center;
    overflow: auto hidden;
    scrollbar-width: none;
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
    white-space: nowrap;
  }

  select {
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
