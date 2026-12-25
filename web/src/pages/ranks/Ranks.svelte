<script lang="ts">
  import { onDestroy } from "svelte";
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import { daysBetween } from "../../game/calendar";
  import { nameOf, rankOf, speedOf, STANDINGS } from "../../game/ranks";
  import Emblem from "../../look/Emblem.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import Upright from "../../look/Upright.svelte";
  import { LETTERS_IN_A_WORD } from "../../model";
  import { m } from "../../paraglide/messages";
  import { getLocale } from "../../paraglide/runtime";
  import { app } from "../../state/app.svelte";
  import { tests } from "../../state/tests.svelte";
  import { keyboard } from "../../look/keyboard.svelte";
  import Climb from "./Climb.svelte";
  import Goal from "./Goal.svelte";
  import { hourOf, inWords, likely, pastOf, rulesOf, typical, validOf } from "./speeds";
  import Trials from "./Trials.svelte";

  const { settings, rank } = $derived(app);
  const { standing } = $derived(rank);
  /** Where somebody stood before a test that was judged after its page was closed: whoever goes up
      sees it here. */
  const from = $derived.by(() => {
    const { judged } = tests;
    if (typeof judged?.judgement !== "object") return undefined;
    const others = app.exams.filter(({ id }) => id !== judged.id);
    const before = rankOf(others, settings.language, settings.layout, app.today).standing;
    return before === standing ? undefined : (before ?? null);
  });
  // Told once.
  onDestroy(() => (tests.judged = undefined));
  const valid = $derived(validOf(app.exams, rank, settings));
  const usual = $derived(
    typical(valid) ?? (app.course?.language === settings.language ? likely(app.runs, settings, app.course) : undefined),
  );
  const guest = $derived(!app.info?.me);
  /** Where that speed would stand, for whoever cannot take the tests. */
  const like = $derived(
    STANDINGS.findLast((one) => speedOf(one) * LETTERS_IN_A_WORD <= (usual ?? 0)) ?? { rank: 0, division: 0 },
  );

  const season = $derived.by(() => {
    const [year = "", quarter = ""] = rank.season.id.split("-");
    return m.ranks_season({ quarter, year, days: daysBetween(app.today, rank.season.to) });
  });
  const seasonOf = (id: string) => {
    const [year = "", quarter = ""] = id.split("-");
    return m.ranks_season_of({ quarter, year });
  };
  /** Said only by whoever has more than one of them. */
  const pair = $derived.by(() => {
    const others = app.exams.some(
      ({ language, layout }) => language !== settings.language || layout !== settings.layout,
    );
    if (!others) return "";
    const locale = getLocale();
    return m.ranks_pair({
      language: new Intl.DisplayNames(locale, { type: "language" }).of(settings.language) ?? "",
      layout: app.layout?.name[locale] ?? app.layout?.name["en"] ?? settings.layout,
    });
  });

  const test = () => go("/ranks/test");
</script>

{#snippet none(title: string, why: string)}
  <h2 style:--letters={title.length}><Upright text={title} /></h2>
  <p><Upright text={why} /></p>
{/snippet}

{#snippet white()}
  {@const name = standing ? nameOf(standing) : m.ranks_test({ number: valid.length + 1 })}
  {#if guest}
    {@render none(m.ranks_guest(), usual ? m.ranks_guest_like({ rank: nameOf(like) }) : m.ranks_guest_more())}
    {#if keyboard.here}<SpaceBar label={m.ranks_free()} onpress={() => go("/type/test:60s")} />{/if}
  {:else if keyboard.here && !app.online}
    {@render none(name, m.ranks_offline())}
    <SpaceBar label={m.ranks_path()} onpress={() => go("/")} />
  {:else if standing}
    <Goal {rank} {standing} {valid} label={m.ranks_go()} onpress={test} />
  {:else}
    {@render none(name, rulesOf())}
    {#if keyboard.here}<SpaceBar label={m.ranks_go()} onpress={test} />
    {:else}<div></div><p><Upright text={m.path_touch()} /></p>{/if}
  {/if}
{/snippet}

<div class="ranks">
<Page
  ground="mint"
  here="ranks"
  over
  name={m.ranks_name()}
  title={usual ? inWords(usual, settings.unit) : m.ranks_new()}
  {...!guest && { lead: season }}
>
  {#snippet told()}
    <p class="judged" role="status">{tests.waiting
        ? m.ranks_waiting({ time: hourOf(tests.waiting.until) })
        : typeof tests.judged?.judgement === "string"
          ? m.ranks_lost({ reason: tests.judged.judgement })
          : ""}</p>
    {#if guest}<p><TextButton label={m.ranks_login()} href="/login" /></p>
    {:else if pair}<p>{pair} <TextButton label={m.ranks_change()} href="/settings" /></p>{/if}
    {#if !guest && app.exams.length === 0 && app.path?.unit.kind === "keys" && !app.path.finished}<p>{m.ranks_alphabet()}</p>{/if}
    <!-- With news to tell there is no room above the ball. -->
    {#if rank.past.length > 0 && !tests.waiting && typeof tests.judged?.judgement !== "string"}
      <ul class="past" aria-label={m.ranks_past()}>
        {#each pastOf(rank) as { season: id, standing: best } (id)}
          <li><Emblem standing={best} size={58} /><span><b>{nameOf(best)}</b> {seasonOf(id)}</span></li>
        {/each}
      </ul>
    {/if}
  {/snippet}
  {#key standing}
    {#if guest || standing}
      <Climb standing={standing ?? like} {from} guess={!standing}>{@render white()}</Climb>
    {:else}
      <Trials exams={valid}>{@render white()}</Trials>
    {/if}
  {/key}
</Page>
</div>

<style>
  /* The highest jumps begin where the title ends. */
  @media (min-width: 641px) {
    .ranks :global(.told > p) {
      max-width: 48vw;
    }
  }

  @media (max-width: 640px) {
    .ranks :global(.told) {
      margin-bottom: 1.5rem;
    }
  }

  /* It is there before it says something, or nobody would hear it. */
  .judged:empty {
    position: absolute;
  }

  .past {
    display: flex;
    flex-wrap: wrap;
    gap: calc(12 * var(--d)) max(1.25rem, calc(30 * var(--d)));
    margin-top: calc(20 * var(--d));
  }

  /* In a low window the ball needs the room, in a very narrow one they do not fit in a row. */
  @media (max-height: 760px) and (min-width: 641px), (max-width: 360px) {
    .past li:nth-child(n + 2) {
      display: none;
    }
  }

  .past li {
    display: flex;
    gap: 0.625rem;
    align-items: center;
    font-size: max(1.125rem, calc(21 * var(--d)));
  }

  .past span {
    line-height: 1.2;
  }

  .past b {
    display: block;
    font-weight: 700;
  }
</style>
