<script lang="ts">
  import { named } from "../../app/names";
  import Page from "../../app/Page.svelte";
  import type { Section, Unit } from "../../learn/types";
  import Disc from "../../look/Disc.svelte";
  import { keyboard } from "../../look/keyboard.svelte";
  import Stars from "../../look/Stars.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import Flight from "./Flight.svelte";
  import { starsIn, widest } from "./items";
  import Known from "./Known.svelte";
  import { familiesOf } from "./place";

  const path = $derived(app.path);
  const TOLD = { done: m.path_done, now: m.path_now, later: m.path_later };
  let known = $state(false);

  /** The hard challenge of a section that is behind, while nobody has won it. */
  const hardOf = ({ units }: Section) => {
    const last = units.at(-1);
    if (!path || !last || path.stateOf(last) !== "done") return undefined;
    return path.stopsOf(last).find(({ stop, state }) => stop.kind === "hard" && state === "now");
  };

  /** On a phone three of them stand side by side, or two when a word is too long for that. */
  function leastOf({ units }: Section): number {
    const letters = Math.max(...units.map(({ names }) => widest(named(names))));
    if (letters > 11) return 8.5;
    return letters > 10 ? 7 : 6.5;
  }

  /** The page opens where the ball is. */
  function seen(ball: HTMLElement): void {
    if (ball.getBoundingClientRect().bottom > innerHeight - 100) ball.scrollIntoView({ block: "center" });
  }
</script>

{#if path}
  {@const { units, sections, branches } = path.course}
  {@const done = units.filter((unit) => path.stateOf(unit) === "done").length}
  {@const all = units.length}
  {#snippet block(unit: Unit)}
    {@const state = path.stateOf(unit)}
    {@const here = state === "now" && !path.finished}
    {#if here}<i {@attach seen}><Disc /></i>{/if}
    <a class="block {state}" href={here ? "/" : `/path/${unit.id}`} aria-current={state === "now" ? "step" : undefined}>
      <b><Upright text={named(unit.names)} /></b><span class="unseen">, {TOLD[state]()}</span>
      {#if state === "done" && !path.skipped.has(unit.id)}
        {@const stars = starsIn(path.stopsOf(unit))}
        <span class="stars">
          <Stars won={1} all={1} label={m.path_unit_stars()} />
          <Upright text={m.path_unit_won(stars)} />
        </span>
      {/if}
    </a>
  {/snippet}
  <Page
    ground="sky"
    here="path"
    title={m.path_whole()}
    lead={path.finished ? m.path_whole_done({ all }) : m.path_whole_more({ done, all })}
  >
    {#each sections as section (section.id)}
      {@const now = section.id === path.unit.group && !path.finished}
      {@const hard = hardOf(section)}
      <Flight title={named(section.names)} count={section.units.length} across={Math.max(8, section.units.length)} least={leastOf(section)} here={now ? section.units.indexOf(path.unit) : -1}>
        {#snippet links()}
          {#if now && keyboard.here}<TextButton label={m.path_known()} onpress={() => (known = !known)} />{/if}
          {#if hard}<TextButton label={m.path_hard_open()} about={named(section.names)} href="/type/{hard.place}" />{/if}
          {#if now && known}<div class="known"><Known {section} oncancel={() => (known = false)} /></div>{/if}
        {/snippet}
        {#snippet step(index)}{@const unit = section.units[index]}{#if unit}{@render block(unit)}{/if}{/snippet}
      </Flight>
    {/each}
    {#if branches.length > 0}
      {@const families = familiesOf(path.course)}
      <Flight title={m.path_end()} count={families.length} across={families.length} least={9}>
        {#snippet links()}<TextButton label={m.path_branches()} href="/branches" />{/snippet}
        {#snippet step(index)}<div class="block"><b><Upright text={named(families[index]?.names ?? {})} /></b></div>{/snippet}
      </Flight>
    {/if}
  </Page>
{/if}

<style>
  .known {
    flex-basis: 100%;
    margin-top: 0.5rem;
  }

  /* You are here: on the step, or on its foot where another row is right above. */
  i {
    position: absolute;
    z-index: 1;
    right: 0.75em;
    bottom: 0.4em;
    width: 1.75em;
    height: 1.75em;
  }

  @media (min-width: 1101px) {
    i {
      right: calc(50% + 0.55em);
      bottom: 100%;
      width: 2.5em;
      height: 2.5em;
    }
  }

  .stars {
    display: flex;
    gap: 0.35em;
    align-items: center;
    font-size: 1rem;
  }
</style>
