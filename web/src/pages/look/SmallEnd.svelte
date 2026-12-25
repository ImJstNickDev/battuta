<script lang="ts">
  import Ball from "../../look/Ball.svelte";
  import HighFive from "../../look/HighFive.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import Upright from "../../look/Upright.svelte";

  const MARKS = [
    { name: "Arrivo", detail: "64 lettere", won: true },
    { name: "Precisione", detail: "62 al primo colpo", won: true },
    { name: "Velocità", detail: "28 parole al minuto", won: false },
  ];
</script>

<div class="battuta sun">
  <h1>Tappa finita!</h1>
  <p>Hai finito la riga centrale.</p>
  <div class="hand"><HighFive /></div>
  {#each MARKS as { name, detail, won }, index (name)}
    <i class:won style:left="{70 + index * 210}px" style:bottom="{100 + index * 26}px"></i>
    <div class="step" class:won style:left="{100 + index * 210}px" style:height="{110 + index * 26}px">
      <b><Upright text={name} /></b><br /><Upright text={detail} />
    </div>
  {/each}
  <div class="goal">
    <div class="strike">
      <h2 style:--letters="6"><Upright text="Laghi" /></h2>
      <p><Upright text="Due minuti" /></p>
      <SpaceBar label="Premi spazio per continuare" onpress={() => {}} />
    </div>
  </div>
  <Ball x={870} y={-240} points={62} unit="punti" grown />
  <div class="bar"><i></i></div>
</div>

<style>
  .battuta {
    height: var(--height);
    padding: 2.5rem var(--margin);
  }

  h1 {
    font-size: calc(110 * var(--d));
  }

  i,
  .step,
  .goal,
  .hand,
  .bar {
    position: absolute;
  }

  .battuta > i {
    width: 7rem;
    height: 7rem;
    margin-left: -1rem;
    background: var(--later);
    clip-path: polygon(50% 0, 64% 32%, 98% 35%, 72% 58%, 80% 92%, 50% 74%, 20% 92%, 28% 58%, 2% 35%, 36% 32%);
  }

  .battuta > i.won {
    background: var(--you);
  }

  .step,
  .goal {
    bottom: 0;
    background: var(--later);
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  .step {
    width: 204px;
    padding: 0.5rem 1rem;
    line-height: 1.25;
  }

  .step.won {
    background: var(--done);
    color: var(--on-done);
  }

  .goal {
    left: 740px;
    width: 700px;
    height: 240px;
    background: var(--strike);
    color: var(--on-strike);
  }

  .goal .strike {
    width: 400px;
  }

  .hand {
    --tall: 400px;

    bottom: 160px;
    left: 700px;
  }

  .bar {
    --thick: 1.75rem;

    top: 230px;
    left: 70px;
    width: 520px;
  }

  .bar i {
    width: 60%;
  }
</style>
