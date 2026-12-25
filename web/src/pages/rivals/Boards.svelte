<script lang="ts">
  import { getBoards } from "../../api/client";
  import type { BoardRow } from "../../api/generated/BoardRow";
  import type { Boards } from "../../api/generated/Boards";
  import { inFigures } from "../../app/numbers";
  import Page from "../../app/Page.svelte";
  import { seasonOf } from "../../game/calendar";
  import { nameOf } from "../../game/ranks";
  import Choice from "../../look/Choice.svelte";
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
    } catch {
      away = true;
    }
  }

  $effect(() => {
    if (joined && app.info?.me && app.info.boards) void read();
  });

  function leave(): void {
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

  const lead = $derived.by(() => {
    if (board === "week") return m.rivals_board_week_more();
    if (board === "rank") return m.rivals_board_rank_more({ day: dayName(seasonOf(app.today).to) });
    return m.rivals_board_streak_more();
  });

  const rows = $derived(boards?.[board] ?? []);
  const total = $derived(boards?.people[board] ?? 0);
  const people = $derived(
    rows.map((row): Climber => ({ person: row.person, me: row.me, place: row.place, told: resultOf(row) })),
  );

  /** As the others would see this person, before they join. */
  const example = $derived.by((): Climber[] => {
    return [
      {
        person: myself(),
        me: true,
        place: undefined,
        told: [
          ...(app.rank.standing ? [nameOf(app.rank.standing)] : []),
          m.rivals_days({ count: app.streak.days }),
        ].join(", "),
      },
    ];
  });
</script>

{#snippet choose()}
  <div class="choose">
    <Choice label={m.rivals_board()} {options} bind:value={board} onchoose={() => (all = false)} />
    <p class="words">
      {#if all}<TextButton label={m.rivals_steps()} onpress={() => (all = false)} />
      {:else if total > 5}
        <TextButton label={m.rivals_everybody({ count: total })} onpress={() => (all = true)} />
      {/if}
      <TextButton label={m.rivals_unjoin()} onpress={leave} />
    </p>
  </div>
{/snippet}

{#snippet join_()}
  <div class="join"><SpaceBar alone label={m.rivals_join_go()} onpress={() => app.set("boards", true)} /></div>
{/snippet}

<Gate {away} onretry={read}>
  {#if app.info && !app.info.boards}
    <Page ground="pink" here="rivals" title={m.rivals_boards_none()} lead={m.rivals_boards_none_more()}>
      <TextButton label={m.rivals_back()} href="/rivals" />
    </Page>
  {:else if !joined}
    <Page ground="pink" here="rivals" title={m.rivals_join()} name={m.rivals_boards()} lead={m.rivals_join_more()} told={join_} over>
      <Flight people={example} label={m.rivals_boards()} empty={5} />
    </Page>
  {:else if boards}
    <Page
      ground="pink"
      here="rivals"
      title={total === 0 ? m.rivals_empty_board() : placed(rows, total) || ABSENT[board]()}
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
    margin-top: calc(20 * var(--d));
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
