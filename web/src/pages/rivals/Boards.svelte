<script lang="ts">
  import { tick } from "svelte";
  import { ApiError, getBoards } from "../../api/client";
  import type { BoardRow } from "../../api/generated/BoardRow";
  import type { Boards } from "../../api/generated/Boards";
  import { inFigures } from "../../app/numbers";
  import Out from "../../app/Out.svelte";
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import { seasonOf } from "../../game/calendar";
  import { nameOf } from "../../game/ranks";
  import Choice from "../../look/Choice.svelte";
  import { toTitle } from "../../look/focus";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { placed } from "./boards";
  import Flight, { type Climber } from "./Flight.svelte";
  import Gate from "./Gate.svelte";
  import Listed from "./Listed.svelte";
  import { dayName, myself, told } from "./said";

  type Board = "week" | "rank" | "streak";

  let boards = $state.raw<Boards>();
  let away = $state(false);
  /** An admin has taken this person out. */
  let out = $state(false);
  let board = $state<Board>("week");
  /** All of them, as a list. */
  let all = $state(false);

  const joined = $derived(app.settings.boards);
  const { language } = $derived(app.settings);

  /** The server answers only who has joined, and has to hear of it first. */
  let known = app.settings.boards;

  async function read(): Promise<void> {
    away = false;
    try {
      if (!known) await app.sync();
      known = true;
      boards = await getBoards(language, app.today);
    } catch (error) {
      if (error instanceof ApiError && error.code === "unlisted") out = true;
      else away = true;
    }
  }

  $effect(() => {
    if (joined && app.info?.me && app.info.boards) void read();
  });

  // The button that was pressed is often gone with what it has changed. On arrival nothing was pressed.
  let pressed = false;
  $effect(() => {
    void [all, joined, boards];
    if (pressed) void back();
  });

  async function back(): Promise<void> {
    await tick();
    if (document.activeElement === document.body) toTitle();
  }

  function show(everybody: boolean): void {
    pressed = true;
    all = everybody;
  }

  function join(): void {
    pressed = true;
    app.set("boards", true);
  }

  function leave(): void {
    pressed = true;
    app.set("boards", false);
    known = false;
    boards = undefined;
  }

  const resultOf = ({ value, standing }: BoardRow): string => {
    if (board === "week") return m.rivals_points({ count: value, points: inFigures(value) });
    if (board === "streak") return m.rivals_days({ count: value });
    return standing ? `${nameOf(standing)}, ${told(value)}` : told(value);
  };
  const NAMES: Record<Board, () => string> = {
    week: m.rivals_board_week,
    rank: m.rivals_board_rank,
    streak: m.rivals_board_streak,
  };
  const ABSENT: Record<Board, () => string> = {
    week: m.rivals_absent_week,
    rank: m.rivals_absent_rank,
    streak: m.rivals_absent_streak,
  };
  const options = (["week", "rank", "streak"] as const).map((value) => ({ value, label: NAMES[value]() }));

  const rows = $derived(boards?.[board] ?? []);
  const total = $derived(boards?.people[board] ?? 0);
  const place = $derived(placed(rows, total));
  /** What the numbers are, or how to have one. */
  const lead = $derived.by(() => {
    const day = dayName(seasonOf(app.today).to);
    if (board === "week") return place ? m.rivals_board_week_more() : m.rivals_absent_week_more();
    if (board === "rank") return place ? m.rivals_board_rank_more({ day }) : m.rivals_absent_rank_more({ day });
    return place ? m.rivals_board_streak_more() : m.rivals_absent_streak_more();
  });
  const people = $derived(
    rows.map(
      (row): Climber => ({
        person: row.person,
        me: row.me,
        place: row.place,
        told: resultOf(row),
        standing: board === "rank" ? row.standing : undefined,
      }),
    ),
  );

  /** As the others would see this person, before they join. */
  const example = $derived.by((): Climber[] => {
    return [
      {
        person: myself(),
        me: true,
        place: undefined,
        standing: app.rank.standing,
        told: [
          ...(app.rank.standing ? [nameOf(app.rank.standing)] : []),
          ...(app.streak.days > 0 ? [m.rivals_days({ count: app.streak.days })] : []),
        ].join(", "),
      },
    ];
  });
</script>

{#snippet choose()}
  <div class="choose">
    <Choice unseen label={m.rivals_board()} {options} bind:value={board} onchoose={() => (all = false)} />
    <p class="words">
      {#if all}<TextButton label={m.rivals_steps()} onpress={() => show(false)} />
      {:else if total > 5}
        <TextButton label={m.rivals_everybody()} onpress={() => show(true)} />
      {/if}
      <TextButton label={m.rivals_unjoin()} onpress={leave} />
    </p>
  </div>
{/snippet}

{#snippet join_()}
  <div class="join"><SpaceBar alone label={m.rivals_join_go()} onpress={join} /></div>
{/snippet}

<Gate {away} onretry={read}>
  {#if app.info && !app.info.boards}
    <Out ground="pink" here="rivals" title={m.rivals_boards_none()} lead={m.rivals_boards_none_more()} name={m.rivals_name()} label={m.rivals_back_space()} onpress={() => go("/rivals")} />
  {:else if out}
    <Out ground="pink" here="rivals" title={m.rivals_unlisted()} lead={m.rivals_unlisted_more()} name={m.rivals_name()} label={m.rivals_back_space()} onpress={() => go("/rivals")} />
  {:else if !joined}
    <Page ground="pink" here="rivals" title={m.rivals_join()} name={m.rivals_boards()} lead={m.rivals_join_more()} told={join_} over>
      <Flight people={example} label={m.rivals_boards()} empty={5} />
    </Page>
  {:else if boards}
    <Page
      ground="pink"
      here="rivals"
      title={total === 0 ? m.rivals_empty_board() : place || ABSENT[board]()}
      name={m.rivals_boards()}
      {lead}
      told={choose}
      over={!all}
    >
      {#if all}
        <Listed {people} label={NAMES[board]()} />
      {:else}
        <Flight {people} {total} label={NAMES[board]()} onall={() => (all = true)} />
      {/if}
    </Page>
  {/if}
</Gate>

<style>
  .choose {
    /* The ball stands on what is chosen. */
    margin-top: max(1.25rem, calc(20 * var(--d)));
  }

  .words {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.5rem;
    margin-top: 0.5rem;
  }

  .join {
    margin-top: calc(22 * var(--d));
  }
</style>
