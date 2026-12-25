<script lang="ts">
  import { EXPORT } from "../../api/client";
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { hands } from "../path/hands.svelte";
  import { adviceIn } from "./advice";
  import Columns from "./Columns.svelte";
  import Fact from "./Fact.svelte";
  import { chosenNow } from "./filter.svelte";
  import { headOf, NAMES, oneIn, readyFor, strikesOf } from "./heads";
  import { columnsOf, daysOf, minutesOf } from "./practice";
  import { readings } from "./readings.svelte";
  import { agoDay, count, dayName, inUnit, isWithin, minutes, speedWords, unitName } from "./say";
  import Strip from "./Strip.svelte";
  import { trendIn } from "./trend";
  import Weeks from "./Weeks.svelte";

  const read = readings(chosenNow, () => 0);
  const { runs, speeds, keys, known } = $derived(read);
  const usual = $derived(speeds?.usual);

  const title = $derived(usual ? speedWords(usual.speed) : m.me_first_title());
  const lead = $derived(
    runs.length === 0 ? m.me_first_lead() : speeds ? trendIn(speeds) : m.me_reading(),
  );

  const advice = $derived(adviceIn(keys, chosenNow().language));
  const letters = $derived(oneIn(runs));
  const days = $derived(columnsOf(runs, app.today));
  /** Three pieces are enough here, and each has room for its name. */
  const pieces = $derived.by(() => {
    if (!keys?.minute) return [];
    const { typing, parts } = keys.minute;
    const mistakes = parts.find(({ cause }) => cause === "mistakes")?.seconds ?? 0;
    return [
      { key: "typing", value: typing, on: true, name: m.me_piece_typing() },
      { key: "mistakes", value: mistakes, name: m.me_piece_mistakes() },
      { key: "rest", value: 60 - typing - mistakes, name: m.me_piece_rest() },
    ].filter(({ value }) => value > 0);
  });

  /** What can already say something. The others are counted, and come one by one. */
  const more = $derived.by(() => {
    const all = (["pairs", "fingers", "signs", "rhythm", "language", "runs"] as const).map(
      (subject) => ({
        subject,
        head: readyFor(subject, read) ? headOf(subject, { runs, speeds, keys, known }) : undefined,
      }),
    );
    const some = all.filter(({ head }) => !head?.early);
    return { some, early: all.length - some.length };
  });
</script>

<Page ground="sky" here="me" name={m.me_name()} {title} {lead}>
  <Weeks
    weeks={usual ? (speeds?.weeks ?? []) : []}
    usual={usual?.speed}
    waiting={runs.length > 0 && !speeds}
  >
    <!-- Never another thing to do under a finger that is already on the space bar. -->
    {#if keys || runs.length === 0}
      <h2><Upright text={advice.title} /></h2>
      <p><Upright text={advice.more} /></p>
      {#if hands.typing}
        <SpaceBar label={advice.action} onpress={() => go(advice.href)} />
      {:else}
        <p><Upright text={m.path_touch()} /></p>
      {/if}
    {/if}
  </Weeks>

  {#if app.runs.length > 0}
    <div class="facts">
      {#if usual && speeds}
        {@const { latest } = speeds}
        <Fact
          title={m.me_between({ low: inUnit(usual.low), high: inUnit(usual.high) })}
          more={m.me_between_more({ unit: unitName() })}
          href="/me/about/speed"
          link={m.me_look_speed()}
        >
          <Columns
            label={m.me_speed_latest({ count: latest.length })}
            items={latest.map((speed, index) => ({
              key: index,
              value: speed,
              on: isWithin(speed, usual.low, usual.high),
            }))}
            ends={[m.me_speed_latest({ count: latest.length }), m.me_last()]}
          />
        </Fact>
      {/if}
      {#if runs.length > 0}
        {@const { typed, right } = strikesOf(runs)}
        <Fact
          title={letters > 0 ? m.me_one_in({ count: letters }) : m.me_no_mistakes()}
          more={m.me_mistakes_lead({ right: count(right), typed: count(typed) })}
          href="/me/about/mistakes"
          link={m.me_look_mistakes()}
        >
          {#if letters > 1 && letters <= 60}
            <Columns
              label={m.me_one_in({ count: letters })}
              items={Array.from({ length: letters }, (_, index) => ({
                key: index,
                value: 1,
                on: index < letters - 1,
              }))}
            />
          {/if}
        </Fact>
      {/if}
      <Fact
        title={keys?.minute
          ? m.me_minute_title({ count: keys.minute.typing })
          : keys
            ? m.me_early()
            : m.me_minute()}
        more={keys?.minute
          ? m.me_minute_more()
          : read.partial
            ? m.me_partial()
            : keys
              ? m.me_minute_early()
              : m.me_reading()}
        href="/me/about/minute"
        link={m.me_look_minute()}
      >
        {#if keys?.minute}<Strip label={m.me_minute()} items={pieces} />{/if}
      </Fact>
      <Fact
        title={minutes(minutesOf(runs))}
        more={m.me_practice_more({ count: daysOf(runs) })}
        href="/me/about/practice"
        link={m.me_look_practice()}
      >
        {#if runs.length > 0}
          <Columns
            label={m.me_practice_more({ count: daysOf(runs) })}
            items={days.map(({ day, minutes: value }) => ({ key: day, value }))}
            ends={[dayName(days[0]?.day ?? app.today), agoDay(app.today)]}
          />
        {/if}
      </Fact>
    </div>

    <nav aria-label={m.me_subjects()}>
      <ul>
        {#each more.some as { subject, head } (subject)}
          <li>
            <a href="/me/about/{subject}">{NAMES[subject]()}</a>
            <p>{head?.title}</p>
          </li>
        {/each}
      </ul>
      {#if more.early > 0}<p class="early">{m.me_subjects_early({ count: more.early })}</p>{/if}
    </nav>
  {/if}

  <footer>
    <TextButton href="/settings" label={m.settings_name()} />
    {#if app.info?.me && app.info.me.role !== "user"}
      <TextButton href="/admin" label={m.admin_name()} />
    {/if}
    <TextButton
      label={m.me_download()}
      href={app.info?.me && app.online ? EXPORT : "/settings/data"}
    />
  </footer>
</Page>

<style>
  .facts {
    display: grid;
    gap: max(3rem, calc(64 * var(--d)));
    margin-top: 1rem;
  }

  ul {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
    gap: 1.5rem 3rem;
    margin-top: 1.5rem;
  }

  nav a {
    font-size: 1.75rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.2;
  }

  .early {
    margin-top: 1.5rem;
  }

  footer {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 2.5rem;
    margin-top: 1rem;
  }
</style>
