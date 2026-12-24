<script lang="ts">
  import { untrack } from "svelte";
  import Controls from "./Controls.svelte";
  import { LEARNERS } from "./data/learner";
  import { read, type Run, simulate } from "./data/run";
  import { TEXTS } from "./data/texts";
  import { closing, learnerFrom } from "./data/yours";
  import InksHome from "./inks/Home.svelte";
  import InksResults from "./inks/Results.svelte";
  import InksSession from "./inks/Session.svelte";
  import LinesHome from "./lines/Home.svelte";
  import LinesResults from "./lines/Results.svelte";
  import LinesSession from "./lines/Session.svelte";
  import { readAddress, toAddress, typed, view } from "./view.svelte";

  /** What each page introduces. On the first day the space bar is new too. */
  const FRESH = { first: "isamet ", twentieth: "gu", finished: "", yours: "" };

  const measured = $derived(typed.run && read(typed.run));
  const simulated = $derived(view.stage === "yours" ? "finished" : view.stage);
  const learner = $derived(
    view.stage === "yours" && measured ? learnerFrom(measured) : LEARNERS[simulated],
  );
  const lines = $derived(TEXTS[simulated]);
  // What was typed here wins over the simulation, as long as it is the same page.
  const mine = $derived(
    typed.run !== null && (view.stage === "yours" || typed.run.lines === lines),
  );
  const report = $derived(
    mine && measured ? measured : read(simulate(lines, LEARNERS[simulated])),
  );
  /** Who reads the results. A comparison with somebody who does not exist would say nothing. */
  const reader = $derived(mine ? { ...learner, before: undefined } : learner);
  const after = $derived(closing(learner, report, mine));

  const Home = $derived(view.direction === "inks" ? InksHome : LinesHome);
  const Session = $derived(view.direction === "inks" ? InksSession : LinesSession);
  const Results = $derived(view.direction === "inks" ? InksResults : LinesResults);

  let controls = $state(true);

  /** What the home draws: it starts from the last drawing, so a change is seen happening. */
  let drawn = $state.raw(untrack(() => (view.screen === "done" ? after : learner)));
  $effect(() => {
    const next = view.screen === "done" ? after : learner;
    if (view.screen === "session" || view.screen === "results") return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => (drawn = next));
    });
    return () => cancelAnimationFrame(frame);
  });

  $effect(() => history.replaceState(null, "", toAddress()));
  $effect(() => {
    document.documentElement.style.colorScheme = view.theme === "auto" ? "" : view.theme;
  });

  function finish(run: Run): void {
    typed.run = run;
    view.screen = "results";
  }

  /** Today's page stays typed, even if one more was started and left. */
  const leave = () => (view.screen = mine ? "done" : "home");

  function onkeydown(event: KeyboardEvent): void {
    if (event.key === "F9") controls = !controls;
    if (event.key !== "Escape") return;
    if (view.screen === "session") leave();
    if (view.screen === "results") view.screen = "done";
  }
</script>

<svelte:window onhashchange={readAddress} {onkeydown} />

<div class="prototype" class:bare={!controls}>
  {#if controls}<Controls hastyped={typed.run !== null} />{/if}
  <div class="screen">
    {#if view.screen === "home" || view.screen === "done"}
      <Home
        learner={view.screen === "done" ? after : learner}
        {drawn}
        onstart={() => (view.screen = "session")}
        onreview={() => (view.screen = "results")}
      />
    {:else if view.screen === "session"}
      {#key lines}
        <Session
          {learner}
          {lines}
          fresh={new Set(FRESH[view.stage])}
          onfinish={finish}
          onleave={leave}
        />
      {/key}
    {:else}
      <Results learner={reader} {report} onclose={() => (view.screen = "done")} />
    {/if}
  </div>
</div>

<style>
  .prototype {
    --bar: 2.25rem;
    --height: calc(100svh - var(--bar));

    display: grid;
    grid-template-rows: var(--bar) minmax(var(--height), auto);
  }

  .bare {
    --bar: 0rem;
  }

  .bare .screen {
    grid-row: 2;
  }

  .screen {
    display: grid;
    min-width: 0;
  }

  @media (max-width: 700px) {
    .prototype:not(.bare) {
      --bar: 6.5rem;
    }
  }
</style>
