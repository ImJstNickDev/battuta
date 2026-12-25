<script lang="ts">
  import { untrack } from "svelte";
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import params from "../../../../shared/params.json";
  import { ApiError } from "../../api/client";
  import type { ExamPaper } from "../../api/generated/ExamPaper";
  import { characters } from "../../engine/typing";
  import { rankOf } from "../../game/ranks";
  import type { RankState } from "../../game/types";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import { m } from "../../paraglide/messages";
  import { app, type Outcome } from "../../state/app.svelte";
  import { tests } from "../../state/tests.svelte";
  import Typing, { type Written } from "../lesson/Typing.svelte";
  import End from "./End.svelte";
  import type { Result } from "./ending";
  import { rulesOf, validOf } from "./speeds";

  let over = $state.raw<{ paper: ExamPaper; outcome: Outcome; before: RankState }>();
  /** Another text: every one of them is typed once. */
  let round = $state(0);

  function leave(): void {
    // Whoever has read how it went here does not have to read it there.
    if (over && result?.judgement !== "away") tests.judged = undefined;
    go("/ranks", true);
  }

  async function ask(): Promise<ExamPaper | undefined> {
    // The page of the ranks says what an account is for.
    if (app.info && !app.info.me) {
      leave();
      return undefined;
    }
    try {
      return await tests.ask();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.code !== "offline" && error.code !== "unauthorized") return undefined;
      // The page of the ranks knows what to say about these two.
      await app.sync();
      leave();
      return undefined;
    }
  }

  /** Asked once for each round, whatever changes in the facts while somebody types. */
  const asked = $derived.by(() => {
    void round;
    return untrack(ask);
  });

  let broken = $state.raw<unknown>();
  $effect(() => {
    // The page of what went wrong is that of the whole app.
    if (broken) throw broken;
  });

  async function finish(paper: ExamPaper, written: Written): Promise<void> {
    const { settings, rank: before } = app;
    const outcome = await app.finish({ place: `exam:${paper.id}`, language: settings.language, ...written });
    tests.keep(paper);
    // A server that takes its time does not keep the hands on a page that is over.
    await Promise.race([tests.handIn(outcome.run), new Promise((resolve) => setTimeout(resolve, 1500))]);
    over = { paper, outcome, before };
  }

  /** While the server is away the test waits, and this page changes when it has been judged. */
  const result = $derived.by((): Result | undefined => {
    if (!over) return undefined;
    const { paper, outcome, before } = over;
    const { settings } = app;
    const judgement = tests.judged?.id === paper.id ? tests.judged.judgement : "away";
    const unread =
      typeof judgement !== "string" && judgement.counts && !app.exams.some(({ id }) => id === paper.id);
    const exams = unread ? [...app.exams, judgement] : app.exams;
    const after = rankOf(exams, settings.language, settings.layout, app.today);
    const valid = validOf(exams, after, settings);
    return { before, after, valid, score: outcome.run.score, judgement, until: paper.expires_at };
  });

  function again(): void {
    over = undefined;
    round += 1;
  }
</script>

{#if over && result}
  {#key result.judgement}<End {result} points={over.outcome.points} onagain={again} onclose={leave} />{/key}
{:else}
  {#await asked}
    <main class="battuta mint" aria-busy="true"><p class="unseen">{m.ranks_asking()}</p></main>
  {:then paper}
    {#if paper && app.layout}
      <Typing
        name={m.ranks_text()}
        language={app.settings.language}
        ground="mint"
        lines={paper.lines}
        manner="flow"
        layout={app.layout}
        known={new Set(characters(paper.lines.join(" ")))}
        usual={app.path?.usual ?? params.speed.first}
        intro={rulesOf()}
        seconds={paper.seconds}
        strict
        onfinish={(written) => finish(paper, written).catch((error: unknown) => (broken = error))}
        onleave={leave}
      />
    {:else}
      <Page ground="mint" here="ranks" title={m.ranks_failed()} lead={m.ranks_failed_more()}>
        <SpaceBar alone label={m.ranks_again()} onpress={again} />
      </Page>
    {/if}
  {/await}
{/if}

<style>
  main {
    min-height: var(--height);
  }
</style>
