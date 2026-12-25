<script lang="ts">
  import Page from "../../app/Page.svelte";
  import type { Section } from "../../learn/types";
  import Disc from "../../look/Disc.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import { getLocale } from "../../paraglide/runtime";
  import { app } from "../../state/app.svelte";
  import { keyboard } from "../../look/keyboard.svelte";
  import { named } from "./items";
  import Known from "./Known.svelte";
  import { familiesOf } from "./place";

  const path = $derived(app.path);
  const TOLD = { done: m.path_done, now: m.path_now, later: m.path_later };
  const listed = new Intl.ListFormat(getLocale(), { type: "unit" });
  let known = $state(false);

  /** The hard challenge of a section that is behind, while nobody has won it. */
  const hardOf = ({ units }: Section) => {
    const last = units.at(-1);
    if (!path || !last || path.stateOf(last) !== "done") return undefined;
    return path.stopsOf(last).find(({ stop, state }) => stop.kind === "hard" && state === "now");
  };
</script>

{#if path}
  {@const { units, sections, branches } = path.course}
  {@const done = units.filter((unit) => path.stateOf(unit) === "done").length}
  {@const all = units.length}
  <Page
    ground="sky"
    here="path"
    title={m.path_whole()}
    lead={path.finished ? m.path_whole_done({ all }) : m.path_whole_more({ done, all })}
  >
    <ol class="sections">
      {#each sections as section (section.id)}
        {@const now = section.id === path.unit.group && !path.finished}
        {@const hard = hardOf(section)}
        <li>
          <div class="name">
            <h2>{named(section.names)}</h2>
            {#if now && keyboard.here}<TextButton label={m.path_known()} onpress={() => (known = !known)} />{/if}
            {#if hard}<TextButton label={m.path_hard_open()} about={named(section.names)} href="/type/{hard.place}" />{/if}
          </div>
          <ol class="units">
            {#each section.units as unit, index (unit.id)}
              {@const state = path.stateOf(unit)}
              {@const here = state === "now" && !path.finished}
              <li style:--rise={index}>
                {#if here}<i><Disc /></i>{/if}
                <a
                  class={state}
                  href={here ? "/" : `/path/${unit.id}`}
                  aria-current={state === "now" ? "step" : undefined}
                  ><span><Upright text={named(unit.names)} /></span><span class="unseen">, {TOLD[state]()}</span></a
                >
              </li>
            {/each}
          </ol>
          {#if now && known}<div class="known"><Known {section} oncancel={() => (known = false)} /></div>{/if}
        </li>
      {/each}
      {#if branches.length > 0}
        <li>
          <div class="name"><h2>{m.path_end()}</h2></div>
          <div>
            <p>{listed.format(familiesOf(path.course).map(({ names }) => named(names)))}</p>
            <TextButton label={m.path_branches()} href="/branches" />
          </div>
        </li>
      {/if}
    </ol>
  </Page>
{/if}

<style>
  .sections {
    display: grid;
    gap: calc(22 * var(--d));
  }

  .sections > li {
    display: grid;
    grid-template-columns: max(10.5rem, calc(152 * var(--d))) minmax(0, 1fr);
    gap: 0.5rem 2.25rem;
    align-items: end;
  }

  h2 {
    font-size: max(1.625rem, calc(23 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }

  .known {
    grid-column: 1 / -1;
  }

  .units {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    align-items: end;
    font-size: max(1rem, calc(14.4 * var(--d)));
  }

  .units li {
    position: relative;
    flex: 1 1 5rem;
    max-width: 10em;
  }

  /* Each section is a flight of steps. */
  a {
    display: block;
    min-height: calc(3.25em + 0.3em * var(--rise));
    padding: 0.5em 0.2em 0.5em 0.625em;
    background: var(--later);
    font-weight: 700;
    letter-spacing: -0.01em;
    line-height: 1.15;
    text-decoration: none;
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  /* You are here. */
  i {
    position: absolute;
    bottom: calc(100% + 1px);
    left: 1.75em;
    width: 1.25em;
    height: 1.25em;
  }

  a:hover {
    background: color-mix(in oklab, var(--later), var(--ink) 14%);
  }

  .done {
    background: var(--done);
    color: var(--on-done);
  }

  .done:hover {
    background: color-mix(in oklab, var(--done), var(--on-done) 16%);
  }

  .now,
  .now:hover {
    background: var(--strike);
    color: var(--on-strike);
  }

  @media (max-width: 1100px) {
    /* As tall as the others, so that they form columns. The corners lean out on the left. */
    .units {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(6.6rem, 1fr));
      align-items: stretch;
      margin-left: 1.5rem;
    }

    .units li {
      max-width: none;
    }

    a {
      height: 100%;
      min-height: 3.75rem;
      padding-left: 0.5em;
    }

    i {
      display: none;
    }

  }

  @media (max-width: 860px) {
    .sections > li {
      grid-template-columns: minmax(0, 1fr);
    }

    .name {
      display: flex;
      flex-wrap: wrap;
      gap: 0 1.5rem;
      align-items: baseline;
    }
  }
</style>
