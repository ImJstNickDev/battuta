<script module lang="ts">
  /** The arrow that was just pressed: on the page of another unit it keeps the focus. */
  let pressed = "";
</script>

<script lang="ts">
  import { named } from "../../app/names";
  import { go } from "../../app/router.svelte";
  import { daysBetween } from "../../game/calendar";
  import type { Branch, PathState, Unit } from "../../learn/types";
  import { toTitle } from "../../look/focus";
  import { keyboard } from "../../look/keyboard.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { rowOf, spotOf, type Prize } from "./items";
  import Scene from "./Scene.svelte";
  import ViewWord from "./ViewWord.svelte";
  import Week from "./Week.svelte";

  interface Props {
    /** Where somebody is on the way that is on the page: the common path, or a branch. */
    path: PathState;
    unit: Unit;
    /** All the units of that way. */
    among: readonly Unit[];
    branch?: Branch | undefined;
  }

  const { path, unit, among, branch }: Props = $props();

  /** Days without typing after which somebody is welcomed back. */
  const AWAY = 10;

  const progress = $derived(path.stateOf(unit));
  /** The whole page is about what to do now. */
  const today = $derived(progress === "now");
  const at = $derived(among.indexOf(unit));
  const group = $derived(branch ?? path.course.sections.find(({ id }) => id === unit.group));
  const inside = $derived(group?.units.indexOf(unit) ?? -1);

  const first = $derived(today && app.runs.length === 0 && unit.number === 1);
  const away = $derived.by(() => {
    const last = app.runs.at(-1);
    return today && last ? daysBetween(last.day, app.today) : 0;
  });

  const prize = $derived.by((): Prize => {
    const next = among[at + 1];
    if (next) return { name: named(next.names), hint: spotOf(path.course, next) };
    return branch ? { name: m.path_branch_end(), hint: "" } : { name: m.path_end(), hint: m.path_end_hint() };
  });

  const reason = $derived.by(() => {
    if (away >= AWAY) return m.path_return_more({ days: away });
    if (progress === "done") return path.skipped.has(unit.id) ? m.path_jumped() : m.path_behind();
    return unit.reason ? named(unit.reason) : "";
  });

  const onPad = $derived(app.settings.digits === "keypad");
  function changeDigits(): void {
    app.set("digits", onPad ? "row" : "keypad");
    // The space bar begins the stop again, and does not press this word.
    toTitle();
  }

  const home = (other: Unit) => (path.stateOf(other) === "now" && !path.finished ? "/" : `/path/${other.id}`);

  const keep = (side: string) => (link: HTMLElement) => {
    if (pressed === side) link.focus();
    pressed = "";
  };

  let known = $state(false);

  // Working out the slow pairs takes longer than the next text can wait for them.
  $effect(() => {
    if (app.runs.length > 0)
      void import("../../state/numbers").then(({ slowNow }) => slowNow()).catch(console.error);
  });
</script>

{#snippet arrow(side: "before" | "after", other: Unit | undefined, drawing: string)}
  {#if other}
    {@const label = side === "before" ? m.path_before : m.path_after}
    <a
      href={home(other)}
      aria-label={label({ name: named(other.names) })}
      onclick={() => (pressed = side)}
      {@attach keep(side)}><svg viewBox="0 0 12 20" aria-hidden="true"><path d={drawing} /></svg></a
    >
  {:else}
    <span class="none"><svg viewBox="0 0 12 20" aria-hidden="true"><path d={drawing} /></svg></span>
  {/if}
{/snippet}

{#snippet told()}
  {#if reason}<p class="reason">{reason}</p>{/if}
  <div class="line">
    <nav aria-label={m.path_units()}>
      <span>{group && m.path_unit({ section: named(group.names), number: inside + 1, all: group.units.length })}</span>
      {@render arrow("before", among[at - 1], "M10 2L3 10l7 8")}
      {@render arrow("after", among[at + 1], "M2 2l7 8-7 8")}
    </nav>
    <TextButton label={branch ? m.path_branches() : m.path_whole()} href={branch ? "/branches" : "/path"} />
    {#if first}<TextButton label={m.path_first_test()} href="/start" />
    {:else if today && keyboard.here}<TextButton label={m.path_known()} onpress={() => (known = !known)} />{/if}
    {#if branch && unit.source?.startsWith("digits:")}
      <TextButton label={onPad ? m.path_with_row() : m.path_with_pad()} onpress={changeDigits} />
    {/if}
    <ViewWord />
  </div>
  <!-- Not on the first visit, so what they weigh waits. -->
  {#if known && group}
    {#await import("./Known.svelte") then { default: Known }}
      <Known {unit} section={branch ? undefined : group} oncancel={() => (known = false)} />
    {/await}
  {/if}
  {#if !today}
    <div class="back"><SpaceBar alone label={keyboard.here ? m.path_back() : m.path_back_touch()} onpress={() => go("/")} /></div>
  {:else}
    {#if branch}
      {#await import("./Followed.svelte") then { default: Followed }}<Followed course={path.course} />{/await}
    {/if}
    {#if !first && !known}<Week streak={app.streak} />{/if}
  {/if}
{/snippet}

<!-- Also when a stop arrives that was done on another device: the ball jumps on from here. -->
{#key `${unit.id} ${path.at}`}
  <Scene
    title={named(unit.names)}
    {told}
    row={rowOf(path, unit, prize)}
    way={branch?.id ?? path.course.language}
    unit={unit.number}
  />
{/key}

<style>
  .reason {
    max-width: max(46rem, calc(780 * var(--d)));
    font-size: max(1.125rem, calc(23 * var(--d)));
    text-wrap: balance;
  }

  nav {
    display: flex;
    align-items: center;
  }

  nav span:first-child {
    text-wrap: balance;
    margin-right: 0.4em;
  }

  nav :is(a, .none) {
    display: grid;
    place-content: center;
    width: max(1.6em, var(--finger));
    height: max(1.4em, var(--finger));
    color: inherit;
  }

  nav .none {
    color: var(--later);
  }

  nav a:hover {
    background: var(--later);
  }

  svg {
    width: 0.5em;
    fill: none;
    stroke: currentcolor;
    stroke-width: 3;
  }

  .back {
    margin-top: calc(6 * var(--d));
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.2em;
    align-items: center;
  }
</style>
