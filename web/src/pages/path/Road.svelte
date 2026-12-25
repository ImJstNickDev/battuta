<script lang="ts">
  import { onMount } from "svelte";
  import Metronome from "../../look/Metronome.svelte";
  import { staged } from "../../look/stage";
  import { LEAN, play, type Point, type Stage } from "../../look/stairs";
  import { behind, type ViewProps } from "./items";
  import PrizeName from "./Prize.svelte";
  import { along, bendTo, type Key, keysOf, mixed, scrollOf, topOf } from "./road";
  import Sign from "./Sign.svelte";
  import Strike from "./Strike.svelte";

  const { row, from, tempo, entered, next }: ViewProps = $props();

  const { items, here, prize } = $derived(row);
  const aside = $derived(items.findIndex(({ extra }) => extra));
  const count = $derived(items.length + 1);

  let map: HTMLElement;
  let stage = $state.raw<Stage>();
  // svelte-ignore state_referenced_locally
  let place = $state(from ?? here);
  /** How much of the way to the next key is done. */
  let share = $state(0);
  /** How far the road has been moved to the left. */
  let left = $state(0);

  const smooth = $derived(share * share * (3 - 2 * share));
  const keys = $derived.by(() => {
    if (!stage) return [];
    const now = keysOf(count, place, stage, aside);
    return share > 0 ? mixed(now, keysOf(count, here, stage, aside), smooth) : now;
  });
  const last = $derived(keys.at(-1));
  /** The road comes in from the edge of the window. */
  const entry = $derived<Point>([-60, keys[0]?.way[1] ?? 0]);
  const ways = $derived(
    keys.map(({ way }, index) => ({ from: keys[index - 1]?.way ?? entry, to: way })),
  );

  /** The middle of the upper edge of a key, or the edge of the window. */
  const feet = (index: number): Point => {
    const key = keys[index];
    return key ? topOf(key) : entry;
  };

  const lift = (index: number, [wayX, wayY]: Point): Point => {
    const [footX, footY] = feet(index);
    return [footX - wayX, footY - wayY];
  };

  /** The metronome stands on a key, and follows the road from one to the next. */
  const pawn = $derived.by((): Point => {
    if (share === 0) return feet(place);
    const step = place + smooth * (here - place);
    const index = Math.min(here - 1, Math.floor(step));
    const part = step - index;
    const way = ways[index + 1];
    if (!way) return feet(here);
    const [x, y] = bendTo(way.from, way.to, part).end;
    // From the middle of the key to its upper edge.
    const [liftX, liftY] = along(lift(index, way.from), lift(index + 1, way.to), part);
    return [x + liftX, y + liftY];
  });

  const stateOf = (index: number) => {
    if (here < 0) return index <= behind(items) ? "done" : "later";
    if (index === place && place === here) return "now";
    return index <= place ? "done" : "later";
  };

  const scrolled = (index: number, all: readonly Key[], room: Stage) => {
    const key = all[index];
    return key ? scrollOf(key, room) : 0;
  };

  // The key to press stays in the window when its size changes, and while the metronome walks.
  $effect(() => {
    if (!stage) return;
    const start = scrolled(place, keys, stage);
    map.scrollLeft = start + (scrolled(here, keys, stage) - start) * smooth;
  });

  onMount(() => {
    if (place === here) return;
    let stop: (() => void) | undefined;
    const waiting = setTimeout(() => {
      stop = play(800, (done) => {
        share = done;
        if (done === 1) [place, share] = [here, 0];
      });
    }, 320);
    return () => {
      clearTimeout(waiting);
      stop?.();
    };
  });

  /** A wheel goes up and down, the road goes across. */
  function onwheel(event: WheelEvent): void {
    if (event.shiftKey || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    if (document.documentElement.scrollHeight > innerHeight) return;
    map.scrollLeft += event.deltaY;
  }
</script>

<div class="map" bind:this={map} {onwheel} onscroll={({ currentTarget }) => (left = currentTarget.scrollLeft)} {@attach staged((room) => (stage = room))}>
  {#if stage && last}
    <!-- The colour of what comes next stands at the right edge until the road gets there. On a
         phone the words need that place. -->
    <div
      class="ahead {next}"
      style:left="{Math.min(last.x + LEAN * (stage.height - last.y) - 52 * stage.d, left + stage.width + LEAN * (stage.width < 640 ? stage.height : 340 * stage.d))}px"
    ></div>
    <svg class="ways" aria-hidden="true">
      {#each ways as way, index (index)}
        {#if index > 0 || entered}
          <path class={stateOf(index) === "later" ? "later" : ""} class:next={index === count - 1} d={bendTo(way.from, way.to).line} />
        {/if}
      {/each}
      <!-- A short road of its own leads to what nobody has to do. -->
      {#if keys[aside]}
        {@const { x, y, width, height, way } = keys[aside]}
        <path class={stateOf(aside) === "done" ? "" : "later"} d="M{way}L{x + width / 2 - (LEAN * height) / 2} {y - height / 2}" />
      {/if}
      {#if share > 0}
        {#each ways as way, index (index)}
          {@const part = Math.min(1, place + smooth * (here - place) - index + 1)}
          {#if index > place && part > 0 && (index > 0 || entered)}<path d={bendTo(way.from, way.to, part).line} />{/if}
        {/each}
      {/if}
    </svg>
    <ol style:width="{last.x + last.width + stage.margin}px">
      {#each keys as { x, y, width, height }, index (index)}
        {@const item = items[index]}
        {@const state = stateOf(index)}
        <li
          class="key {item ? state : next}"
          aria-current={state === "now" ? "step" : undefined}
          style:left="{x}px"
          style:top="{y - height}px"
          style:width="{width}px"
          style:height="{height}px"
        >
          {#if !item}
            <PrizeName {prize} {width} {height} size={38} enough={0.115 * width} />
          {:else if state === "now"}<Strike {item} />
          {:else}<Sign {item} done={state === "done"} entry={here < 0 && index === 0} />{/if}
        </li>
      {/each}
    </ol>
    {#if here >= 0}
      <div class="pawn" style:transform="translate({pawn[0]}px, {pawn[1]}px)">
        <Metronome {tempo} beating={share === 0 && place === here} />
      </div>
    {/if}
  {/if}
</div>

<style>
  .map {
    --name: 26;

    position: relative;
    min-width: 0;
    overflow: auto hidden;
    scrollbar-width: none;
  }

  .ahead {
    position: absolute;
    inset: 0 0 0 auto;
    width: 200vw;
    background: var(--ground);
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  .ways {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: visible;
    fill: none;
    stroke: var(--done);
    stroke-width: calc(38 * var(--d));
  }

  .later {
    stroke: var(--later);
  }

  ol {
    position: relative;
    height: 100%;
  }

  .key {
    position: absolute;
    background: var(--later);
    color: var(--ink);
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  .done {
    background: var(--done);
    color: var(--on-done);
  }

  .now {
    background: var(--strike);
    color: var(--on-strike);
  }

  /* No colour of another unit there. */
  @media (forced-colors: active) {
    .ahead {
      display: none;
    }

    .key:last-child {
      --later: color-mix(in srgb, Canvas, CanvasText 22%);
    }
  }

  .pawn {
    /* In a low window it fits below the words. */
    --tall: min(calc(150 * var(--d)), calc(0.28 * var(--height) - 88px));

    position: absolute;
    top: 0;
    left: 0;
    width: 0;
    height: 0;
    pointer-events: none;
  }

  @media (max-width: 640px) {
    .pawn {
      --tall: calc(122 * var(--d));
    }
  }

  .pawn > :global(svg) {
    position: absolute;
    bottom: 0;
    translate: -50% 0;
  }
</style>
