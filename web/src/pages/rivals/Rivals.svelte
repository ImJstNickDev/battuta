<script lang="ts">
  import params from "../../../../shared/params.json";
  import { getBoards, getDuels } from "../../api/client";
  import type { Person } from "../../api/generated/Person";
  import type { DuelRow } from "../../api/generated/DuelRow";
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import { addDays } from "../../game/calendar";
  import { hardOfWeek } from "../../game/hard";
  import Disc from "../../look/Disc.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import Stairs from "../../look/Stairs.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import Upright from "../../look/Upright.svelte";
  import { accuracyOf } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { hands } from "../path/hands.svelte";
  import { placed } from "./boards";
  import { seenBy } from "./duels";
  import Pauses from "./Pauses.svelte";
  import { room } from "./room.svelte";
  import { dayName, problem } from "./said";

  interface Step {
    readonly id: "week" | "duels" | "race" | "boards";
    readonly href: string;
    readonly name: string;
    readonly hint: string;
    /** Who stands on it already. */
    readonly people: readonly Person[];
  }

  const { accuracy: needed } = params.hard;
  const me = $derived(app.info?.me);
  const week = $derived(hardOfWeek(app.runs, app.settings.language, app.today));
  const { pauses } = $derived(app.streak);
  const best = $derived(
    Math.max(0, ...app.runs.filter(({ place }) => place === week.place).map(({ score }) => accuracyOf(score))),
  );

  // What the others are doing comes when it comes: the page does not wait for it.
  let duels = $state.raw<readonly DuelRow[]>([]);
  let podium = $state.raw<readonly Person[]>([]);
  let place = $state("");
  async function readDuels(): Promise<void> {
    duels = await getDuels();
  }
  async function readBoards(language: string, today: string): Promise<void> {
    const { week: rows, people } = await getBoards(language, today);
    podium = rows
      .filter((row) => !row.me)
      .slice(0, 3)
      .map(({ person }) => person);
    place = placed(rows, people.week);
  }
  $effect(() => {
    if (!me) return;
    readDuels().catch(problem);
    if (app.info?.boards && app.settings.boards)
      readBoards(app.settings.language, app.today).catch(problem);
  });
  const waiting = $derived(duels.filter((row) => seenBy(row).state === "answer"));

  const steps = $derived.by((): Step[] => {
    const [first] = waiting;
    const guest = m.rivals_guest_step();
    const duel: Step = {
      id: "duels",
      href: "/rivals/duels",
      name: m.rivals_duels(),
      hint: !me ? guest : first ? m.rivals_duels_waiting({ count: waiting.length, name: first.from.name }) : m.rivals_duels_none(),
      people: waiting.slice(0, 3).map(({ from }) => from),
    };
    const race: Step = { id: "race", href: "/rivals/race", name: m.rivals_race(), hint: me ? m.rivals_race_hint() : guest, people: [] };
    return [
      { id: "week", href: `/type/${week.place}`, name: m.rivals_week(), hint: m.rivals_week_done(), people: [] },
      // Only what is done stays behind.
      ...(week.won && !first ? [race, duel] : [duel, race]),
      ...(app.info?.boards
        ? [{ id: "boards", href: "/rivals/boards", name: m.rivals_boards(), hint: me ? place || m.rivals_boards_off() : guest, people: podium } as const]
        : []),
    ];
  });
  /** The first thing that is still to do: the week, then whoever waits for you, then a race. */
  const here = $derived(week.won && me ? 1 : 0);

  const title = $derived(
    week.won ? m.rivals_week_won() : pauses < params.streak.pauses ? m.rivals_week_open() : m.rivals_week_full(),
  );
  const lead = $derived.by(() => {
    if (week.won) return m.rivals_week_won_more({ kept: pauses, day: dayName(addDays(week.until, 1)) });
    if (pauses < params.streak.pauses) return m.rivals_week_open_more({ kept: pauses, most: params.streak.pauses });
    return m.rivals_week_full_more({ most: pauses });
  });
</script>

{#snippet told()}
  <p class="lead">{lead}</p>
  <div class="pauses"><Pauses kept={pauses} prize={week.won ? "won" : "open"} /></div>
  {#if !me}
    <p class="guest">{m.rivals_guest()} <TextButton label={m.rivals_guest_login()} href="/login" /></p>
  {:else if room.problem}<p role="alert">{room.problem}</p>{/if}
{/snippet}

<Page ground="pink" here="rivals" {title} name={m.rivals_name()} {told} over>
  <div class="view">
  <nav class="list" aria-label={m.rivals_name()}>
    {#each steps as { id, href, name, hint }, index (id)}
      {#if index !== here}<p>{#if me}<a {href}>{name}</a>{:else}<b>{name}</b>{/if} <span>{hint}</span></p>{/if}
    {/each}
  </nav>
  {#key here}
    <Stairs count={steps.length} {here} tempo={90} behindFirst={false} need={300} tail={200} widest={250}>
      {#snippet step(index, state)}
        {@const one = steps[index]}
        {#if one && state === "now"}
          <div class="strike">
            {#if one.id === "week"}
              <h2 style:--letters={one.name.length}><Upright text={one.name} /></h2>
              <p>
                <Upright text={best > 0 && !week.won ? m.rivals_week_again({ best, needed }) : m.rivals_week_task({ needed })} />
              </p>
              {#if hands.typing}<SpaceBar label={m.rivals_begin()} onpress={() => go(one.href)} />
              {:else}<p class="touch"><Upright text={m.rivals_touch()} /></p>{/if}
            {:else if one.id === "duels"}
              {@const name = waiting[0]?.from.name ?? ""}
              <h2 style:--letters={m.rivals_duel({ name }).length}><Upright text={m.rivals_duel({ name })} /></h2>
              <p><Upright text={m.rivals_duels_task()} /></p>
              <SpaceBar label={m.rivals_duels_go()} onpress={() => go(`/duel/${waiting[0]?.code}`)} />
            {:else}
              <h2 style:--letters={one.name.length}><Upright text={one.name} /></h2>
              <p><Upright text={m.rivals_race_task()} /> <a href={one.href}><Upright text={m.rivals_race_code()} /></a></p>
              <SpaceBar label={m.rivals_race_make()} onpress={room.make} busy={room.busy} />
            {/if}
          </div>
        {:else if one}
          {#if one.people.length > 0}
            <div class="people">
              {#each one.people as person (person.name)}<Disc look={person.ball} size="max(1.75rem, calc(44 * var(--d)))" />{/each}
            </div>
          {/if}
          <svelte:element this={me ? "a" : "div"} class="sign" href={me ? one.href : undefined}>
            <strong><Upright text={one.name} /></strong>
            <span><Upright text={one.hint} /></span>
          </svelte:element>
        {/if}
      {/snippet}
    </Stairs>
  {/key}
  </div>
</Page>

<style>
  /* Beside the highest step. */
  p.lead {
    max-width: max(17em, min(24em, 50vw));
  }

  p.guest {
    max-width: 22em;
  }

  .pauses {
    margin: calc(14 * var(--d)) 0 calc(8 * var(--d));
  }

  .sign {
    position: absolute;
    inset: 0;
    display: grid;
    gap: 0.25rem;
    align-content: start;
    padding: calc(14 * var(--d)) 0.5rem 0 max(0.875rem, calc(20 * var(--d)));
    line-height: 1.2;
    text-decoration: none;
  }

  a.sign:hover {
    background: color-mix(in oklab, var(--later), var(--ink) 10%);
  }

  strong {
    font-size: max(1.25rem, calc(26 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.05;
  }

  /* They stand on their step, one next to the other. */
  .people {
    --you: var(--done);

    position: absolute;
    bottom: 100%;
    left: calc(16 * var(--d));
    display: flex;
    gap: 4px;
    transform: skewX(calc(-1 * var(--lean)));
    transform-origin: 0 100%;
  }

  .touch {
    align-self: end;
    font-weight: 700;
  }

  .strike a {
    /* Its words are boxes of their own, and an underline does not go through them. */
    border-bottom: 1.5px solid currentcolor;
    font-weight: 700;
    text-decoration: none;
  }

  .view {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    height: 100%;
  }

  /* On a phone the other steps are out of the window. */
  .list {
    display: none;
  }

  @media (max-width: 700px) {
    .view {
      grid-template-rows: auto minmax(26rem, 1fr);
    }

    .list {
      display: grid;
      gap: 0.75rem;
      padding: 1.25rem var(--margin) 0;
    }

    .list :is(a, b) {
      font-weight: 800;
    }
  }
</style>
