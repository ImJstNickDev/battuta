<script lang="ts">
  import Rows from "../../../look/Rows.svelte";
  import { m } from "../../../paraglide/messages";
  import Columns from "../Columns.svelte";
  import { kindName } from "../kinds";
  import type { Speeds } from "../facts";
  import { count, inUnit, isWithin, longDay, minutes, speedWords, unitName } from "../say";
  import Table from "../Table.svelte";

  const { speeds }: { speeds: Speeds } = $props();

  const kinds = $derived(
    speeds.kinds.toSorted((one, two) => two.typical.speed - one.typical.speed),
  );
  const written = $derived(speeds.weeks.filter(({ speed }) => speed !== undefined));
</script>

{#if speeds.usual}
  {@const { latest, usual: { low, high } } = speeds}
  <Columns
    tall
    you
    label={m.me_speed_latest({ count: latest.length })}
    items={latest.map((speed, index) => ({
      key: index,
      value: speed,
      on: isWithin(speed, low, high),
      number: String(inUnit(speed)),
    }))}
  />
{/if}

{#if kinds.length > 1}
  <Rows label={m.me_speed_kinds()} items={kinds} key={({ kind }) => kind}>
    {#snippet row({ kind, typical: { speed, runs } })}
      <h2>{kindName(kind)}</h2>
      <span>{m.me_speed_kind({ speed: speedWords(speed), count: runs })}</span>
    {/snippet}
  </Rows>
{/if}

{#if written.length > 0}
  <Table
    label={m.me_weeks()}
    heads={[m.me_table_week(), unitName(), m.me_table_minutes()]}
    rows={written
      .toReversed()
      .map((week) => [longDay(week.day), count(inUnit(week.speed ?? 0)), minutes(week.minutes)])}
  />
{/if}
