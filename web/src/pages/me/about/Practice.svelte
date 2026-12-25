<script lang="ts">
  import { levelName } from "../../../app/levels";
  import { inFigures } from "../../../app/numbers";
  import { m } from "../../../paraglide/messages";
  import { app } from "../../../state/app.svelte";
  import Columns from "../Columns.svelte";
  import { branchPathOf } from "../../../learn/path";
  import type { Layout } from "../../../learn/types";
  import type { Run } from "../../../model";
  import { chosenNow } from "../filter.svelte";
  import { strikesOf } from "../heads";
  import { columnsOf, isWeekly, keysFor, longestOf } from "../practice";
  import { agoDay, count, dayName, longDay, minutes } from "../say";
  import Table from "../Table.svelte";

  interface Props {
    runs: readonly Run[];
    layout: Layout | undefined;
  }

  const { runs, layout }: Props = $props();

  const days = $derived(columnsOf(runs, app.today));
  /** Each column is a week, from its Monday. */
  const weekly = $derived(isWeekly(runs, app.today));
  const letters = $derived(strikesOf(runs).typed);
  const longest = $derived(longestOf(runs));
  /** The path is the one of the settings: with another keyboard chosen here, nobody knows. */
  const learnt = $derived.by(() => {
    const { path } = app;
    const { language, layout: id } = chosenNow();
    if (!path || !layout || layout.id !== app.settings.layout) return undefined;
    if (language !== app.settings.language || id !== layout.id) return undefined;
    const paths = [
      { units: path.course.units, stateOf: path.stateOf },
      ...path.course.branches.flatMap((branch) => {
        const own = path.finished
          ? branchPathOf(path.course, branch, app.runs, app.events)
          : undefined;
        return own ? [{ units: branch.units, stateOf: own.stateOf }] : [];
      }),
    ];
    return keysFor(
      layout,
      paths.flatMap(({ units, stateOf }) =>
        Array.from(units.findLast((unit) => stateOf(unit) === "done")?.known ?? []),
      ),
    );
  });

  const level = $derived(app.level);
  const streak = $derived(app.streak);
  const wallet = $derived(app.wallet);
  const typed = $derived(days.filter((day) => day.minutes > 0));
</script>

{#if typed.length > 0}
  <Columns
    tall
    you
    label={weekly ? m.me_practice_weeks() : m.me_practice_days()}
    items={days.map((day) => ({
      key: day.day,
      value: day.minutes,
      number: count(Math.round(day.minutes)),
    }))}
    ends={[dayName(days[0]?.day ?? ""), agoDay(app.today)]}
  />
{/if}

<!-- Practice, and nothing else: none of these says how fast somebody is. -->
<ul>
  <li>
    <h2>{m.me_practice_letters({ count: letters, letters: inFigures(letters) })}</h2>
  </li>
  {#if longest}
    <li>
      <h2>{m.me_practice_longest({ time: minutes(longest.minutes) })}</h2>
      <p class="day">{agoDay(longest.day)}</p>
    </li>
  {/if}
  {#if learnt !== undefined && layout}
    <li>
      <h2>{m.me_practice_keys({ count: learnt, all: Object.keys(layout.keys).length })}</h2>
    </li>
  {/if}
  <li>
    <h2>{m.app_streak({ count: streak.days, days: inFigures(streak.days) })}</h2>
    {#if streak.longest > 0}<p>{m.me_streak_longest({ count: streak.longest })}</p>{/if}
  </li>
  {#if app.settings.level}
    <li>
      <h2>
        {m.app_level({ name: levelName(level.name, app.settings.form), level: level.number })}
      </h2>
      {#if level.missing > 0}
        <p>
          {m.me_level_missing({ count: level.missing, points: inFigures(level.missing) })}
        </p>
      {/if}
    </li>
  {/if}
  <li>
    <h2>{m.app_points({ count: wallet.balance, points: inFigures(wallet.balance) })}</h2>
    <p><a href="/shop">{m.shop_name()}</a></p>
  </li>
</ul>

{#if typed.length > 0}
  <Table
    label={m.me_practice()}
    heads={[weekly ? m.me_table_week() : m.me_table_day(), m.me_table_minutes(), m.me_table_runs()]}
    rows={typed
      .toReversed()
      .map((day) => [longDay(day.day), minutes(day.minutes), inFigures(day.runs)])}
  />
{/if}

<style>
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
    gap: 1.5rem 3rem;
  }

  .day::first-letter {
    text-transform: uppercase;
  }

  h2 {
    font-size: 1.75rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }
</style>
