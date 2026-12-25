<script lang="ts">
  import { ITEMS } from "../../game/shop";
  import Ball from "../../look/Ball.svelte";
  import Party from "../../look/Party.svelte";
  import PartyShow from "../../look/PartyShow.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import { staged } from "../../look/stage";
  import { during, type Point, play, type Stage, trace } from "../../look/stairs";
  import Stairs from "../../look/Stairs.svelte";
  import TrailShow from "../../look/TrailShow.svelte";
  import Upright from "../../look/Upright.svelte";
  import { worn } from "../../look/worn.svelte";
  import type { Item, Row } from "../path/items";
  import Road from "../path/Road.svelte";
  import Film from "./Film.svelte";

  const LOOKS = ITEMS.filter(({ slot }) => slot === "trail" || slot === "party").map(({ id }) => id);
  const GROUNDS = ["sky", "pink", "mint", "lilac", "lime", "sun"];

  const asked = new URLSearchParams(location.search);
  let look = $state(asked.get("look") ?? LOOKS[0] ?? "");
  let ground = $state(asked.get("ground") ?? "");
  let view = $state(asked.get("view") ?? "play");
  /** Stops on the last frame, for pictures. */
  const once = asked.has("once");
  let turn = $state(asked.has("once") ? 0 : 1);

  worn.ball = asked.get("ball") ?? worn.ball;
  worn.metronome = asked.get("metronome") ?? worn.metronome;

  const party = $derived(look.startsWith("party."));
  $effect(() => {
    if (party) worn.party = look;
    else worn.trail = look;
  });
  $effect(() => {
    void look;
    if (once) return;
    const again = setInterval(() => (turn += 1), 2600);
    return () => clearInterval(again);
  });

  /** On the road it is the metronome that moves. */
  const rowOf = (here: number): Row => ({
    items: ["Lettere", "Parole", "Frasi", "Sprint", "Pioggia", "Sfida"].map((name, index): Item => {
      const state = index < here ? "done" : index === here ? "now" : "later";
      return { name, task: "", time: "4 minuti", hint: "", state, extra: false };
    }),
    here,
    prize: { name: "H e B", hint: "" },
  });

  let stage = $state.raw<Stage>();
  let clock = $state(0);
  const spot = $derived<Point>([
    (stage?.width ?? 0) - 0.6 * (stage?.margin ?? 0) - 235 * (stage?.d ?? 1) - 100 * (stage?.d ?? 1),
    -250 * (stage?.d ?? 1),
  ]);
  const from = $derived<Point>([spot[0] - 380 * (stage?.d ?? 1), spot[1] - 40 * (stage?.d ?? 1)]);
  const place = $derived(during(from, spot, 96 * (stage?.d ?? 1), clock));
  $effect(() => {
    void turn;
    if (!party || !stage) return;
    return play(360, (share) => (clock = share));
  });

  function onkeydown({ key }: KeyboardEvent): void {
    const step = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0;
    if (step) look = LOOKS[(LOOKS.indexOf(look) + step + LOOKS.length) % LOOKS.length] ?? look;
  }
</script>

<svelte:window {onkeydown} />

<!-- Every trail and every celebration, again and again. A tool, so it has the look of the system. -->
<div class="look">
  <form>
    <select bind:value={look} aria-label="Look">{#each LOOKS as id (id)}<option>{id}</option>{/each}</select>
    <select bind:value={ground} aria-label="Ground"><option value="">usual ground</option>{#each GROUNDS as id (id)}<option>{id}</option>{/each}</select>
    <select bind:value={view} aria-label="View"><option>play</option><option>road</option><option>film</option><option>shop</option></select>
    <span>left and right: another look</span>
  </form>
  <main class="battuta {ground || (party ? 'sun' : 'sky')}">
    {#if view === "film"}
      <Film {look} />
    {:else if view === "shop"}
      <div class="shop">
        {#each LOOKS as id (id)}
          <div>
            {#if id.startsWith("trail.")}<TrailShow look={id} {turn} />
            {:else}
              <PartyShow look={id} {turn} line="il gatto dorme" />
            {/if}
          </div>
        {/each}
      </div>
    {:else if view === "road"}
      {#key turn}
        <Road row={rowOf((turn % 3) + 1)} from={turn % 3} tempo={60} entered next="pink" />
      {/key}
    {:else if party}
      <div class="end" {@attach staged((room) => (stage = room))}>
        <svg><path d={trace(from, spot, 96 * (stage?.d ?? 1), clock)} /></svg>
        {#key turn}
          <Party x={spot[0]} y={spot[1]} d={stage?.d ?? 1} begun={clock === 1} points={170} unit="punti" line="il gatto dorme sul tetto" />
        {/key}
        <div class="goal"><div class="strike"><h2 style:--letters={10}><Upright text="Poi Sprint" /></h2><p><Upright text="dura 30 secondi" /></p><SpaceBar label="Premi spazio per continuare" onpress={() => {}} /></div></div>
        {#if clock < 1}<Ball x={place[0]} y={place[1]} />{/if}
      </div>
    {:else}
      {#key turn}
        <Stairs count={7} here={(turn % 3) + 1} from={turn % 3} tempo={60} need={300}>
          {#snippet step(index, state)}<div class="sign">{#if state === "now"}<b><Upright text="Frasi" /></b>{:else}<Upright text={`Passo ${index + 1}`} />{/if}</div>{/snippet}
        </Stairs>
      {/key}
    {/if}
  </main>
</div>

<style>
  .look {
    --height: calc(100svh - 2rem);

    display: grid;
    grid-template-rows: 2rem minmax(var(--height), auto);
  }

  form {
    display: flex;
    gap: 1rem;
    align-items: center;
    padding: 0 0.75rem;
    background: light-dark(#ffffff, #000000);
    font: 0.8125rem/1.4 system-ui, sans-serif;
  }

  main {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }

  .end {
    position: relative;
    overflow: clip;
  }

  .end svg {
    position: absolute;
    bottom: 0;
    left: 0;
    width: 1px;
    height: 1px;
    overflow: visible;
    fill: none;
    stroke: var(--done);
    stroke-width: calc(8 * var(--d));
  }

  .goal {
    position: absolute;
    right: 0;
    bottom: 0;
    width: calc(0.6 * var(--margin) + 470 * var(--d));
    height: calc(250 * var(--d));
    background: var(--strike);
    color: var(--on-strike);
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  .goal .strike {
    width: calc(470 * var(--d));
  }

  .sign {
    padding: calc(14 * var(--d)) calc(18 * var(--d));
  }

  .sign b {
    font-size: 4rem;
  }

  .shop {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
    align-content: start;
    padding: 1rem;
  }

  .shop > div {
    width: 15rem;
    height: 14rem;
  }
</style>
