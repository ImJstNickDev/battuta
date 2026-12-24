<script lang="ts">
  import Controls from "./Controls.svelte";
  import { examOf, UNITS } from "./data/course";
  import { type Arrival, Progress } from "./data/progress.svelte";
  import { placeOf } from "./data/ranks";
  import { read, type Score } from "./data/score";
  import ArrivalPage from "./ui/Arrival.svelte";
  import { groundOf } from "./ui/stairs";
  import Lesson from "./ui/Lesson.svelte";
  import Path from "./ui/Path.svelte";
  import Rain from "./ui/Rain.svelte";
  import Ranks from "./ui/Ranks.svelte";
  import { readAddress, toAddress, view } from "./view.svelte";

  interface Place {
    readonly unit: number;
    readonly stop: number;
  }

  const progress = new Progress(view.day);

  let controls = $state(true);
  /** The stop being typed, or just typed. */
  let place = $state.raw<Place>({ unit: progress.unit, stop: progress.stop });
  /** Instead of the stop, the test for the next rank. */
  let exam = $state(false);
  /** Where the piece stood before the last stop, until the path has shown it moving. */
  let from = $state.raw<Place>();
  /** The place among the ranks before the last test, until its page has shown the ball going up. */
  let former = $state<number>();
  let arrival = $state.raw<Arrival>();
  let attempt = $state(0);

  const unit = $derived(UNITS[place.unit]);
  const stop = $derived(exam && unit ? examOf(unit) : unit?.stops[place.stop]);

  /** Another day of the simulated learner: everything typed here is forgotten. */
  function live(day: typeof view.day): void {
    progress.reset(day);
    place = { unit: progress.unit, stop: progress.stop };
    exam = false;
    [from, former] = [undefined, undefined];
    arrival = undefined;
    if (view.page === "arrival") view.page = "path";
  }

  /** To another page: what had moved has been seen. */
  function visit(page: typeof view.page): void {
    [from, former] = [undefined, undefined];
    view.page = page;
  }

  function begin(): void {
    attempt += 1;
    visit("stop");
  }

  function open(next: Place): void {
    [place, exam] = [next, false];
    begin();
  }

  function test(): void {
    [place, exam] = [{ unit: progress.unit, stop: progress.stop }, true];
    begin();
  }

  function leave(): void {
    view.page = exam ? "ranks" : "path";
  }

  function finish(score: Score): void {
    if (!stop) return;
    former = progress.standing ? placeOf(progress.standing) : -1;
    from = { unit: progress.unit, stop: progress.stop };
    arrival = exam ? progress.attempt(stop, score) : progress.arrive(place.unit, place.stop, score);
    view.page = "arrival";
  }

  /** The end of a stop, for whoever opens that page without typing. */
  function sample(): Arrival {
    from = { unit: progress.unit, stop: progress.stop };
    const typed = stop?.lines.join(" ").length ?? 0;
    return progress.arrive(place.unit, place.stop, {
      accuracy: 96,
      speed: progress.usual + 4,
      points: Math.ceil(0.96 * typed),
      typed,
      advice: progress.advice,
    });
  }

  $effect(() => history.replaceState(null, "", toAddress()));
  $effect(() => {
    document.documentElement.style.colorScheme = view.theme === "auto" ? "" : view.theme;
  });
  $effect(() => {
    if (view.page === "arrival" && !arrival) arrival = sample();
    if (view.page !== "arrival") arrival = undefined;
  });

  function onkeydown(event: KeyboardEvent): void {
    if (event.key === "F9") controls = !controls;
    if (event.key === "Escape" && (view.page === "stop" || view.page === "arrival")) leave();
  }

  function onhashchange(): void {
    const { day } = view;
    readAddress();
    if (view.day !== day) live(view.day);
  }
</script>

<svelte:window {onhashchange} {onkeydown} />

<div class="prototype" class:bare={!controls}>
  {#if controls}<Controls onday={live} />{/if}
  <div class="screen">
    {#if view.page === "path"}
      {#key view.day}
        <Path {progress} {from} onopen={open} onranks={() => visit("ranks")} />
      {/key}
    {:else if view.page === "ranks"}
      <Ranks {progress} ground={groundOf(progress.unit)} from={former} onpath={() => visit("path")} ontest={test} />
    {:else if view.page === "arrival" && arrival}
      <ArrivalPage
        {arrival}
        ground={groundOf(progress.unit)}
        onclose={leave}
        onagain={begin}
      />
    {:else if view.page === "stop" && unit && stop}
      {#key attempt}
        {#if stop.kind === "rain"}
          <Rain
            {stop}
            ground={groundOf(place.unit)}
            pace={60_000 / progress.usual}
            onfinish={finish}
            onleave={leave}
          />
        {:else}
          <Lesson
            {stop}
            ground={groundOf(place.unit)}
            known={place.unit > 0 ? unit.letters : new Set(stop.lines.join(""))}
            first={place.unit === 0 && place.stop === 0}
            pace={60_000 / progress.usual}
            advice={progress.advice}
            onfinish={(run) => finish(read(run))}
            onleave={leave}
          />
        {/if}
      {/key}
    {/if}
  </div>
</div>

<style>
  .prototype {
    --bar: 2.25rem;
    --height: calc(100svh - var(--bar));
    /* One design pixel: the drawings grow with the window. */
    --d: clamp(0.72px, min(calc(var(--height) / 810), calc(100vw / 1180)), 1.6px);
    --margin: max(1.25rem, 4.4vw);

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
</style>
