<script lang="ts">
  import params from "../../../../shared/params.json";
  import { EXPORT } from "../../api/client";
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import Upright from "../../look/Upright.svelte";
  import { speedOf } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { isTrained } from "../../state/numbers";
  import { keyboard } from "../../look/keyboard.svelte";
  import { afterPath } from "../path/items";
  import { adviceIn } from "./advice";
  import { handsIn } from "./fingers";
  import Columns from "./Columns.svelte";
  import Fact from "./Fact.svelte";
  import First from "./First.svelte";
  import { chosenNow } from "./filter.svelte";
  import { headOf, NAMES, oneIn, readyFor, strikesOf } from "./heads";
  import { columnsOf, daysOf, minutesOf } from "./practice";
  import { readings } from "./readings.svelte";
  import { agoDay, count, dayName, inUnit, isWithin, minutes, speedWords, unitName } from "./say";
  import Strip from "./Strip.svelte";
  import { trendIn } from "./trend";
  import Weeks from "./Weeks.svelte";

  const read = readings(chosenNow, () => 0);
  const { runs, speeds, keys, texts, layout, known } = $derived(read);
  const usual = $derived(speeds?.usual);

  const title = $derived(usual ? speedWords(usual.speed) : m.me_name());
  const lead = $derived(speeds ? trendIn(speeds) : m.app_wait());

  /** Without a single exercise the steps are the whole page. */
  const empty = $derived(app.runs.length === 0);
  const next = $derived((app.path && afterPath(app.path, app.settings.branch)) ?? m.me_path_title());
  const advice = $derived(
    adviceIn(keys, chosenNow().language, handsIn(app.layout), next, isTrained),
  );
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

  /** What can already say something. */
  const more = $derived(
    ([
      "keys",
      "fingers",
      "pairs",
      "words",
      "signs",
      "rhythm",
      "language",
      "runs",
    ] as const)
      .map((subject) => ({
        subject,
        head: readyFor(subject, read) ? headOf(subject, { runs, speeds, keys, texts, layout, known }) : undefined,
      }))
      .filter(({ head }) => !head?.early),
  );
</script>

{#snippet guest()}
  <p>{m.me_guest()} <TextButton label={m.settings_guest_login()} href="/login" /></p>
{/snippet}

{#snippet white()}
  <!-- Never another thing to do under a finger that is already on the space bar. -->
  {#if keys || runs.length === 0}
    <h2 class="long"><Upright text={advice.title} /></h2>
    {#if advice.more}<p><Upright text={advice.more} /></p>{/if}
    {#if keyboard.here}
      <SpaceBar label={advice.action} onpress={() => go(advice.href)} />
    {:else}
      <p><Upright text={m.path_touch()} /></p>
    {/if}
  {/if}
{/snippet}

<Page
  ground="sky"
  here="me"
  name={m.me_name()}
  over={empty}
  {title}
  {lead}
  {...!empty && !app.info?.me && { told: guest }}
>
  {#if !usual && (speeds || empty)}
    <First runs={speeds?.latest ?? []} needed={speeds?.needed ?? params.progress.typicalFrom} among={!empty}>
      {@render white()}
    </First>
  {:else}
    <Weeks weeks={speeds?.weeks ?? []} usual={usual?.speed} waiting={!speeds}>{@render white()}</Weeks>
  {/if}

  {#if !empty}
    <div class="facts">
      {#if usual && speeds}
        {@const { latest } = speeds}
        <Fact
          title={m.me_between({ low: inUnit(usual.low), high: inUnit(usual.high) })}
          more={m.me_between_more({ unit: unitName() })}
          href="/me/about/speed"
          link={NAMES.speed()}
        >
          <Columns
            label={m.me_speed_latest({ count: latest.length })}
            items={latest.map(({ id, score }) => ({
              key: id,
              value: speedOf(score),
              on: isWithin(speedOf(score), usual.low, usual.high),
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
          link={NAMES.mistakes()}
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
      {#if !keys || keys.minute}
        <Fact
          title={keys?.minute ? m.me_minute_title({ count: keys.minute.typing }) : m.app_wait()}
          href="/me/about/minute"
          link={NAMES.minute()}
        >
          {#if keys?.minute}<Strip label={NAMES.minute()} items={pieces} />{/if}
        </Fact>
      {/if}
      <Fact
        title={minutes(minutesOf(runs))}
        more={m.me_practice_more({ count: daysOf(runs) })}
        href="/me/about/practice"
        link={NAMES.practice()}
      >
        {#if runs.length > 0}
          <Columns
            label={NAMES.practice()}
            items={days.map(({ day, minutes: value }) => ({ key: day, value }))}
            ends={[dayName(days[0]?.day ?? app.today), agoDay(app.today)]}
          />
        {/if}
      </Fact>
    </div>

    <nav aria-label={m.me_subjects()}>
      <ul>
        {#each more as { subject, head } (subject)}
          <li>
            <a href="/me/about/{subject}">{NAMES[subject]()}</a>
            <p>{head?.title}</p>
          </li>
        {/each}
      </ul>
    </nav>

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
  {/if}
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
    display: inline-block;
    align-content: center;
    min-width: var(--finger);
    min-height: var(--finger);
    font-size: 1.75rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.2;
  }

  footer {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 2.5rem;
    margin-top: 1rem;
  }
</style>
