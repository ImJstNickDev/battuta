<script lang="ts">
  import { levelName } from "../../../app/levels";
  import { inFigures } from "../../../app/numbers";
  import { m } from "../../../paraglide/messages";
  import { app } from "../../../state/app.svelte";
  import Columns from "../Columns.svelte";
  import type { Day } from "../practice";
  import { agoDay, count, dayName, longDay, minutes } from "../say";
  import Table from "../Table.svelte";

  interface Props {
    days: readonly Day[];
    /** Each of them is a week, from its Monday. */
    weekly: boolean;
  }

  const { days, weekly }: Props = $props();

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

<!-- Practice, and nothing else: these three say nothing about how fast somebody is. -->
<ul>
  <li>
    <h2>{m.app_streak({ count: streak.days, days: inFigures(streak.days) })}</h2>
    <p>{m.me_streak_longest({ count: streak.longest })}</p>
  </li>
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
  <li>
    <h2>{m.app_points({ count: wallet.balance, points: inFigures(wallet.balance) })}</h2>
    <p>
      {m.me_points_earned({ count: wallet.earned, points: inFigures(wallet.earned) })}
      <a href="/shop">{m.me_points_shop()}</a>
    </p>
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
    gap: 1.5rem;
  }

  h2 {
    font-size: 1.75rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }
</style>
