<script lang="ts">
  import params from "../../../../shared/params.json";
  import { getBoards } from "../../api/client";
  import type { Person } from "../../api/generated/Person";
  import type { DuelRow } from "../../api/generated/DuelRow";
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import { addDays } from "../../game/calendar";
  import { hardOfWeek } from "../../game/hard";
  import { firstLate } from "../../learn/course";
  import Disc from "../../look/Disc.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import Stairs from "../../look/Stairs.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import Upright from "../../look/Upright.svelte";
  import { accuracyOf } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { keyboard } from "../../look/keyboard.svelte";
  import { placed } from "./boards";
  import { endOf, readDuels, seenBy } from "./duels";
  import Pauses from "./Pauses.svelte";
  import { room } from "./room.svelte";
  import { dayName, MOST, problem } from "./said";

  interface Step {
    readonly id: "week" | "duels" | "race" | "boards";
    readonly href: string;
    readonly name: string;
    readonly hint: string;
    /** Who stands on it already. */
    readonly people: readonly Person[];
  }

  const WEEK = 7 * 24 * 60 * 60 * 1000;
  const { accuracy: needed } = params.hard;
  const me = $derived(app.info?.me);
  const week = $derived(hardOfWeek(app.runs, app.settings.language, app.today));
  const { pauses } = $derived(app.streak);
  const best = $derived(
    Math.max(0, ...app.runs.filter(({ place }) => place === week.place).map(({ score }) => accuracyOf(score))),
  );

  // What the others are doing comes when it comes: the page does not wait for it.
  let duels = $state.raw<readonly DuelRow[]>();
  let podium = $state.raw<readonly Person[]>([]);
  let place = $state("");
  async function readBoards(language: string, today: string): Promise<void> {
    const { week: rows, people } = await getBoards(language, today);
    podium = rows
      .filter((row) => !row.me)
      .slice(0, 3)
      .map(({ person }) => person);
    place = placed(rows, people.week) || m.rivals_absent_week();
  }
  $effect(() => {
    if (!me) return;
    void readDuels().then((rows) => (duels = rows), () => (duels = []));
    if (app.info?.boards && app.settings.boards)
      readBoards(app.settings.language, app.today).catch(problem);
  });
  const waiting = $derived((duels ?? []).filter((row) => seenBy(row).state === "answer"));
  /** The last answer to a challenge of ours, for a week: nothing else tells whoever sent it. */
  const news = $derived.by(() => {
    const answered = (duels ?? []).find(({ mine, speeds }) => mine && speeds);
    return answered && answered.at > Date.now() - WEEK ? seenBy(answered) : undefined;
  });

  /** There is no room for another pause. */
  const full = $derived(pauses === params.streak.pauses);
  /** The text of the week has the whole alphabet, and wins a pause. */
  const worth = $derived.by(() => {
    const { course, path } = app;
    const whole = course?.units.find(({ group }) => group === firstLate(course));
    return !full && (!whole || path?.stateOf(whole) !== "later");
  });
  const prize = $derived(full ? m.rivals_week_most({ most: pauses }) : m.rivals_week_open());
  const steps = $derived.by((): Step[] => {
    const [first] = waiting;
    const duel: Step = {
      id: "duels",
      href: "/rivals/duels",
      name: m.rivals_duels(),
      hint: first
        ? m.rivals_duels_waiting({ count: waiting.length, name: first.from.name })
        : news ? endOf(news) : m.rivals_duels_none(),
      people: first ? waiting.slice(0, 3).map(({ from }) => from) : news?.other ? [news.other] : [],
    };
    const ofWeek: Step = {
      id: "week",
      href: `/type/${week.place}`,
      name: m.rivals_week(),
      hint: week.won ? m.rivals_week_done() : prize,
      people: [],
    };
    const race: Step = { id: "race", href: "/rivals/race", name: m.rivals_race(), hint: m.rivals_race_people({ most: MOST }), people: [] };
    /** Only what is done stays behind, and guests have nothing else. */
    const usual = [ofWeek, duel, race];
    const order = () => {
      if (week.won || !me) return usual;
      if (first) return [duel, ofWeek, race];
      return worth ? usual : [race, ofWeek, duel];
    };
    return [
      ...order(),
      ...(app.info?.boards
        ? [{ id: "boards", href: "/rivals/boards", name: m.rivals_boards(), hint: place || m.rivals_boards_off(), people: podium } as const]
        : []),
    ];
  });
  /** The first thing that is still to do. */
  const here = $derived.by(() => {
    if (!week.won || !me) return 0;
    return waiting.length > 0 ? 1 : 2;
  });

  /** Pauses say nothing to whoever has come here for the others. */
  const weekly = $derived(week.won || steps[here]?.id === "week");

  /** A name can go on two lines, and only a very long word makes the letters small. */
  const lettersOf = (name: string) =>
    Math.max(14, Math.min(name.length, 18), ...name.split(" ").map((word) => word.length));

  /** Guests have only the week. */
  const title = $derived.by(() => {
    if (me) return m.rivals_title();
    if (week.won) return m.rivals_week_won();
    return prize;
  });
  const lead = $derived.by(() => {
    if (week.won) return m.rivals_week_won_more({ day: dayName(addDays(week.until, 1)) });
    return full ? m.rivals_week_most_more() : m.rivals_week_open_more();
  });
</script>

{#snippet told()}
  {#if weekly}
    <p class="lead">{lead}</p>
    <Pauses kept={pauses} prize={week.won ? "won" : "open"} />
  {/if}
  {#if !me}
    <p>{m.rivals_guest()} <TextButton label={m.rivals_guest_login()} href="/login" /></p>
  {:else if room.problem}<p role="alert">{room.problem}</p>{/if}
{/snippet}

<Page ground="pink" here="rivals" {title} name={m.rivals_name()} {told} over>
  <div class="view" class:listed={me}>
  {#if me}
    <nav class="list" aria-label={m.rivals_name()}>
      {#each steps as { id, href, name }, index (id)}
        {#if index !== here}<TextButton label={name} {href} />{/if}
      {/each}
    </nav>
  {/if}
  <!-- Who waits is known before their name: the button must not change under the hand. -->
  {#if duels || !me?.duels}{#key steps[here]?.id}
    <Stairs count={steps.length} {here} tempo={90} behindFirst={false} need={330} tail={200} widest={250}>
      {#snippet step(index, state, seen)}
        {@const one = steps[index]}
        {#if one && state === "now"}
          <div class="strike">
            {#if one.id === "week"}
              <h2 class="long"><Upright text={one.name} /></h2>
              <p>
                <Upright text={best > 0 && !week.won ? m.rivals_week_again({ best, needed }) : m.rivals_week_task({ needed })} />
              </p>
              {#if keyboard.here}<SpaceBar label={m.rivals_begin()} onpress={() => go(one.href)} />
              {:else}<p class="touch"><Upright text={m.path_touch()} /></p>{/if}
            {:else if one.id === "duels"}
              {@const name = waiting[0]?.from.name ?? ""}
              <h2 class="long" style:--letters={lettersOf(name)}><Upright text={m.rivals_duel({ name })} /></h2>
              <p><Upright text={m.rivals_duels_task()} /></p>
              <SpaceBar label={m.rivals_duels_go()} onpress={() => go(`/duel/${waiting[0]?.code}`)} />
            {:else}
              <h2 style:--letters={one.name.length}><Upright text={one.name} /></h2>
              <p><Upright text={m.rivals_race_task()} /> <a href={one.href}><Upright text={m.rivals_race_have()} /></a></p>
              <SpaceBar label={m.rivals_race_open()} onpress={room.make} busy={room.busy} />
            {/if}
          </div>
        {:else if one}
          {#if one.people.length > 0}
            <div class="people">
              {#each one.people as person (person.name)}<Disc look={person.ball} size="max(1.75rem, calc(44 * var(--d)))" />{/each}
            </div>
          {/if}
          <svelte:element this={me ? "a" : "div"} class="sign" href={me ? one.href : undefined} style:--seen={index === steps.length - 1 ? `${seen}px` : "100%"}>
            <strong><Upright text={one.name} /></strong>
            <span><Upright text={one.hint} /></span>
          </svelte:element>
        {/if}
      {/snippet}
    </Stairs>
  {/key}{/if}
  </div>
</Page>

<style>
  /* Beside the highest step. */
  p.lead {
    max-width: max(17em, min(24em, 50vw));
  }

  .sign {
    position: absolute;
    inset: 0;
    display: grid;
    gap: 0.25rem;
    align-content: start;
    padding: calc(14 * var(--d)) 0.5rem 0 max(0.875rem, calc(20 * var(--d)));
    /* The last step leaves the window, its words do not: at the end of the row 190 are in sight. */
    padding-right: max(0.5rem, 100% - max(var(--seen), 190 * var(--d)) + 1.75rem);
    line-height: 1.2;
    text-decoration: none;
  }

  a.sign:hover {
    background: color-mix(in oklab, var(--later), var(--ink) 10%);
  }

  strong {
    /* "Challenges" is the longest word, and has to stay on a narrow step. */
    font-size: max(1rem, min(calc(26 * var(--d)), calc((var(--narrow) - 1rem) / 5.4)));
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.05;
  }

  /* They stand on their step, one next to the other. */
  .people {
    --you: var(--ink);

    position: absolute;
    bottom: 100%;
    left: calc(16 * var(--d));
    display: flex;
    gap: 4px;
    transform: skewX(calc(-1 * var(--lean)));
    transform-origin: 0 100%;
  }

  /* Two lines: on one it would be smaller than the words below it. */
  .strike .long {
    --letters: 14;

    white-space: normal;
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

  @media (max-width: 640px) {
    .view {
      --least: 24rem;

      grid-template-rows: minmax(var(--least), 1fr);
    }

    .listed {
      grid-template-rows: auto minmax(var(--least), 1fr);
    }

    .list {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 1.5rem;
      padding: 0.75rem var(--margin) 0;
    }
  }

  /* The words of the step take more lines, and have to end above its button. */
  @media (max-width: 370px) {
    .view {
      --least: 28rem;
    }

    .strike p {
      font-size: 1rem;
      line-height: 1.25;
    }
  }
</style>
