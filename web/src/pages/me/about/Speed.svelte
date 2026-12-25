<script lang="ts">
  import Rows from "../../../look/Rows.svelte";
  import params from "../../../../../shared/params.json" with { type: "json" };
  import type { Look } from "../../../learn/look";
  import { speedOf } from "../../../model";
  import { m } from "../../../paraglide/messages";
  import { app } from "../../../state/app.svelte";
  import Columns from "../Columns.svelte";
  import { kindName } from "../kinds";
  import type { Speeds, Texts } from "../facts";
  import {
    agoDay,
    count,
    inUnit,
    isWithin,
    longDay,
    minutes,
    rangeOf,
    speedWords,
    unitName,
  } from "../say";
  import Table from "../Table.svelte";
  import Looks from "./Looks.svelte";

  interface Props {
    speeds: Speeds;
    /** With the wrong keys too. */
    raw: number | undefined;
    /** The speed of whoever looked at the keys before. */
    old: number | undefined;
    /** Every time that somebody has tried without looking at the keys. */
    looks: readonly Look[];
    texts: Texts | undefined;
  }

  const { speeds, raw, old, looks, texts }: Props = $props();
  const along = $derived(texts?.along);
  const least = params.metrics.along;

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
    items={latest.map(({ id, score }) => ({
      key: id,
      value: speedOf(score),
      on: isWithin(speedOf(score), low, high),
      number: String(inUnit(speedOf(score))),
    }))}
    ends={["", agoDay(latest.at(-1)?.day ?? app.today)]}
  />
  {#if old !== undefined}
    {@const speed = speedWords(old)}
    <p>{inUnit(speeds.usual.speed) > inUnit(old) ? m.me_speed_old_past({ speed }) : m.me_speed_old({ speed })}</p>
  {/if}
  {#if raw !== undefined}<p>{m.me_speed_raw({ speed: speedWords(raw) })}</p>{/if}
{/if}

<Looks {looks} />

{#if kinds.length > 1}
  <Rows label={m.me_speed_kinds()} items={kinds} key={({ kind }) => kind}>
    {#snippet row({ kind, typical })}
      <h2>{kindName(kind)}</h2>
      <span>{speedWords(typical.speed)}</span>
    {/snippet}
  </Rows>
{/if}

{#if along}
  <section>
    <h2>
      {along.change === "slower"
        ? m.me_along_slower()
        : along.change === "faster"
          ? m.me_along_faster()
          : m.me_along_same()}
    </h2>
    <Columns
      label={unitName()}
      items={along.speeds.map((speed, index) => ({
        key: index,
        value: speed,
        number: String(inUnit(speed)),
      }))}
      ends={[m.me_along_start(), m.me_along_end()]}
    />
  </section>
{:else if texts}
  <p>{m.me_along_early({ count: least.runs, letters: least.letters })}</p>
{/if}

{#if written.length > 0}
  <Table
    label={m.me_weeks()}
    heads={[m.me_table_week(), unitName(), m.me_table_spread(), m.me_table_minutes()]}
    rows={written
      .toReversed()
      .map(({ day, speed = 0, low = 0, high = 0, minutes: time }) => [
        longDay(day),
        count(inUnit(speed)),
        m.me_between(rangeOf(low, high)),
        minutes(time),
      ])}
  />
{/if}

<style>
  section {
    display: grid;
    gap: 1rem;
    max-width: 40rem;
  }

  section h2 {
    font-size: 1.75rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }
</style>
