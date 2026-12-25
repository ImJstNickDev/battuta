<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import params from "../../../../shared/params.json";
  import { ApiError } from "../../api/client";
  import { characters } from "../../engine/typing";
  import { rankOf } from "../../game/ranks";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import { m } from "../../paraglide/messages";
  import { app, type Outcome } from "../../state/app.svelte";
  import { type Judgement, type Paper, tests } from "../../state/tests.svelte";
  import Typing, { type Rules, type Written } from "../lesson/Typing.svelte";
  import End from "./End.svelte";
  import type { Result } from "./ending";
  import { rulesOf, validOf } from "./speeds";

  let over = $state.raw<{ paper: Paper; outcome: Outcome; earlier: typeof app.exams }>();
  /** What the page has said, while the next one is on its way. */
  let told = $state.raw<Judgement>();
  /** Seconds left to hand it in, for whoever begins at the last moment. */
  const SPARE = 60;
  /** Another text: every one of them is typed once. */
  let round = $state(0);

  function leave(): void {
    read();
    go("/ranks", true);
  }

  /** Whoever has read here how it went does not have to read it on the page of the ranks. */
  function read(): void {
    if (!result || result.judgement === "away") return;
    told = result.judgement;
    tests.judged = undefined;
  }
  // By a link of the header too.
  onDestroy(read);

  async function ask(): Promise<Paper | undefined> {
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

  /** Nobody begins a text that is too old to be handed in: before that, the page closes. */
  function begunInTime({ until, seconds }: Paper): Rules {
    let idle: ReturnType<typeof setTimeout>;
    const begun = () => clearTimeout(idle);
    return {
      open() {
        idle = setTimeout(leave, until - Date.now() - (seconds + SPARE) * 1000);
        return begun;
      },
      run: begun,
    };
  }

  let broken = $state.raw<unknown>();
  $effect(() => {
    // The page of what went wrong is that of the whole app.
    if (broken) throw broken;
  });

  async function finish(paper: Paper, written: Written): Promise<void> {
    const { settings, exams: earlier } = app;
    const outcome = await app.finish({ place: `exam:${paper.id}`, language: settings.language, ...written });
    tests.keep(paper);
    // A server that takes its time does not keep the hands on a page that is over.
    await Promise.race([tests.handIn(outcome.run), new Promise((resolve) => setTimeout(resolve, 1500))]);
    over = { paper, outcome, earlier };
  }

  /** While the server is away the test waits, and this page changes when it has been judged. */
  const result = $derived.by((): Result | undefined => {
    if (!over) return undefined;
    const { paper, outcome, earlier } = over;
    const { settings } = app;
    const judgement = told ?? (tests.judged?.id === paper.id ? tests.judged.judgement : "away");
    const unread =
      typeof judgement !== "string" && judgement.counts && !app.exams.some(({ id }) => id === paper.id);
    const exams = unread ? [...app.exams, judgement] : app.exams;
    // Its season is the one of the day in which it began: midnight may have come since.
    const rank = (known: typeof exams) => rankOf(known, settings.language, settings.layout, outcome.run.day);
    const [before, after] = [rank(earlier), rank(exams)];
    const valid = validOf(exams, after, settings);
    return { before, after, valid, score: outcome.run.score, judgement, until: paper.until };
  });

  function again(): void {
    read();
    over = told = undefined;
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
        rules={begunInTime(paper)}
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
