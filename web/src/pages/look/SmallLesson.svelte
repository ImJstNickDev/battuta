<script lang="ts">
  import italian from "../../../../content/layouts/it-windows.json";
  import type { Layout } from "../../learn/types";
  import Hands from "../../look/Hands.svelte";
  import Way from "../../look/Way.svelte";

  const { ground }: { ground: string } = $props();

  const layout = italian as Layout;
  const known = new Set("asdfghjklr ");
  const words = { space: "spazio", shift: "", altGr: "", enter: "", backspace: "", tab: "" };
</script>

<div class="battuta {ground}">
  <header><span>Esc per uscire</span> <Way share={0.4} /> <b>12</b></header>
  <div class="text">
    <p class="line"
      ><span class="typed">la glas<u>d</u>sa fa f</span><i class="ball"></i><b>r</b>edda alla sala</p
    >
    <p class="next">dalla gala fila la sfida</p>
  </div>
  <p>La r si batte con l’indice sinistro.</p>
  <div class="guide"><Hands {layout} {known} wanted="r" {words} /></div>
</div>

<style>
  .battuta {
    display: grid;
    grid-template-rows: auto auto auto minmax(0, 1fr);
    height: var(--height);
    padding: 0 var(--margin);

    --type: 3.25rem;
    --row: calc(2.3 * var(--type));
  }

  header {
    display: grid;
    grid-template-columns: 1fr 2fr 1fr;
    gap: 2.5rem;
    align-items: center;
    height: 4.5rem;
  }

  header b {
    font-size: 3.25rem;
    line-height: 1;
    text-align: right;
  }

  .text {
    margin: 3rem calc(-1 * var(--margin)) 1rem;
    font-size: var(--type);
    line-height: var(--row);
  }

  .line {
    height: calc(1.7 * var(--type));
    background: var(--strike);
    color: var(--on-strike);
    line-height: calc(1.7 * var(--type));
    white-space: pre;
  }

  .typed {
    display: inline-block;
    padding-left: var(--margin);
    background: var(--done);
    color: var(--on-done);
  }

  .typed u {
    color: var(--wrong);
    text-decoration: underline 0.1em;
    text-underline-offset: 0.2em;
  }

  .line b {
    color: var(--you-on-strike);
    font-weight: 500;
  }

  .ball {
    display: inline-block;
    width: 1.1em;
    height: 1.1em;
    margin: 0 -0.8em 0 -0.3em;
    border-radius: 50%;
    background: var(--you);
    transform: translateY(-1.35em);
  }

  .next {
    padding-left: var(--margin);
  }

  .guide {
    position: relative;
  }
</style>
