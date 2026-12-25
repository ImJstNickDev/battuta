<script lang="ts">
  import { tick } from "svelte";
  import rules from "../../../../shared/params.json";
  import { answerDuel, ApiError, getDuel } from "../../api/client";
  import type { Duel } from "../../api/generated/Duel";
  import type { DuelRow } from "../../api/generated/DuelRow";
  import Header from "../../app/Header.svelte";
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import type { PageProps } from "../../app/routes";
  import { toTitle } from "../../look/focus";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import { accuracyOf, type Run } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { soundEnd, soundOver } from "../../state/sounds";
  import { hands } from "../path/hands.svelte";
  import { reachedAt, type Seen, seenBy } from "./duels";
  import Flight, { type Climber } from "./Flight.svelte";
  import Gate from "./Gate.svelte";
  import Out from "./Out.svelte";
  import { recordOf } from "./run";
  import { inLetters, myself, rounded, told } from "./said";
  import Share from "./Share.svelte";
  import Track, { type Lane } from "./Track.svelte";
  import type { Written } from "../lesson/Typing.svelte";
  import Typist from "./Typist.svelte";

  const { params }: PageProps = $props();

  const code = $derived(params["code"] ?? "");
  const place = $derived(`duel:${code}`);
  /** Milliseconds between two looks at the ghost: the lane glides from one to the next. */
  const OFTEN = rules.duel.look;

  type Doing = "open" | "typing" | "kept" | "again" | "refused" | "gone" | "away";

  let duel = $state.raw<Duel>();
  /** What went wrong, or what this page is doing. */
  let doing = $state<Doing>();

  const row = $derived(duel?.row);
  const seen = $derived(row && seenBy(row));
  const name = $derived(seen?.other?.name ?? "");
  const mine = $derived(app.runs.findLast((run) => run.place === place));
  const letters = $derived([...(duel?.lines.join(" ") ?? "")].length);
  /** How fast the one who made it was: the ghost knows, unless its person has erased the times. */
  const pace = $derived(duel?.ghost.length ? (60_000 * letters) / Math.max(1, duel.ghost.at(-1) ?? 1) : 0);

  async function read(): Promise<void> {
    try {
      duel = await getDuel(code);
      doing = "open";
      // Typed, but the answer did not leave: it leaves now.
      if (!mine || seenBy(duel.row).state !== "answer") return;
      const now = await answer(mine);
      // That was said when it was typed.
      doing = now === "again" ? "open" : now;
    } catch (error) {
      doing = error instanceof ApiError && error.code !== "offline" ? "gone" : "away";
    }
  }
  $effect(() => {
    if (app.info?.me) void read();
  });

  async function answer(run: Run): Promise<Doing> {
    const record = await recordOf(run);
    if (!duel || !record) return "open";
    try {
      const next: DuelRow = await answerDuel(code, record);
      duel = { ...duel, row: next };
      return "open";
    } catch (error) {
      if (!(error instanceof ApiError) || error.code === "offline") return "kept";
      // The keys do not look like a hand on a keyboard. The challenge is still open.
      return error.code === "inconsistent" ? "again" : "refused";
    }
  }

  async function onfinish(written: Written): Promise<void> {
    clearInterval(running);
    const { run } = await app.finish({ place, language: duel?.row.language ?? app.settings.language, ...written });
    doing = await answer(run);
    void soundEnd({ stars: doing === "open" && seen?.state === "won" ? 3 : 1 });
    await tick();
    toTitle();
  }

  /** Letters reached: by you, and by the ghost. */
  let at = $state(0);
  let ghost = $state(0);
  let running: ReturnType<typeof setInterval> | undefined;
  function onmove(index: number): void {
    at = index;
    if (running || index === 0) return;
    const begun = performance.now();
    running = setInterval(() => {
      ghost = reachedAt(duel?.ghost ?? [], performance.now() - begun + OFTEN);
      if (ghost >= letters) clearInterval(running);
    }, OFTEN);
  }
  $effect(() => () => {
    clearInterval(running);
    soundOver();
  });

  const lanes = $derived.by((): Lane[] => {
    if (!row || !seen) return [];
    const me = { id: 0, person: myself(), me: true };
    const nobody = { ...myself(), name: m.rivals_nobody_yet(), ball: "plain" };
    const other = { id: 1, person: seen.other ?? nobody, me: false };
    if (doing === "typing") return [{ ...other, at: ghost / letters }, { ...me, at: at / letters }];
    if (seen.state === "answer") return [{ ...other, at: 1 }, { ...me, at: 0 }];
    if (seen.state === "wait") return [{ ...me, at: 1 }, { ...other, at: 0 }];
    return [{ ...me, at: 1 }, { ...other, at: 1 }];
  });
  /** The one who won, and the other a step below: how far apart they were is in the words. */
  const podium = $derived.by((): Climber[] | undefined => {
    if (doing !== "open" || !seen?.other || (seen.state !== "won" && seen.state !== "lost")) return undefined;
    const won = seen.state === "won";
    const both = [
      { person: myself(), me: true, place: won ? 1 : 2, told: told(seen.mine) },
      { person: seen.other, me: false, place: won ? 2 : 1, told: told(seen.theirs) },
    ];
    return won ? both : both.toReversed();
  });

  const title = $derived.by(() => {
    if (doing === "refused") return m.rivals_duel_refused();
    if (!row || !seen) return "";
    if (doing === "kept") return m.rivals_duel_typed();
    if (doing === "again") return m.rivals_duel_again();
    if (seen.state === "answer") return m.rivals_duel({ name });
    if (seen.state === "wait") return row.to ? m.rivals_duel_wait({ name }) : m.rivals_duel_wait_link();
    if (seen.state === "even") return m.rivals_duel_even();
    return seen.state === "won" ? m.rivals_duel_won() : m.rivals_duel_lost({ name });
  });
  function apart({ mine: own, theirs }: Seen): string {
    const by = Math.abs(rounded(own) - rounded(theirs));
    return inLetters() ? m.rivals_duel_apart_letters({ by }) : m.rivals_duel_apart({ by });
  }
  const lead = $derived.by(() => {
    if (doing === "refused") return m.rivals_duel_refused_more();
    if (doing === "kept") return m.rivals_duel_kept();
    if (doing === "again") return m.rivals_duel_again_more();
    if (!seen) return "";
    if (!seen.mine && !pace) return m.rivals_duel_erased();
    if (seen.state === "answer") return m.rivals_duel_more({ speed: told(pace) });
    if (seen.state === "wait") return m.rivals_duel_yours({ speed: told(pace) });
    const result = seen.state === "even" ? m.rivals_duel_same({ speed: told(seen.mine) }) : apart(seen);
    return mine ? `${result} ${m.rivals_duel_right({ accuracy: accuracyOf(mine.score) })}` : result;
  });

</script>

{#snippet above()}
  <div class="above"><Track {lanes} label={m.rivals_duels()} /></div>
{/snippet}

{#snippet home()}
  <SpaceBar alone deaf={1200} label={m.rivals_back_space()} onpress={() => go("/rivals/duels")} />
{/snippet}

{#snippet ended()}<div class="ended">{@render home()}</div>{/snippet}

<Gate away={doing === "away"} onretry={read}>
  {#if doing === "gone"}
    <Out title={m.rivals_duel_gone()} lead={m.rivals_duel_gone_more()} name={m.rivals_name()} label={m.app_home()} onpress={() => go("/rivals")} />
  {:else if doing === "typing" && duel}
    <Typist
      name={m.rivals_duel({ name })}
      intro={m.rivals_duel_ready({ name })}
      lines={duel.lines}
      language={duel.row.language}
      ghost={{ look: seen?.other?.ball ?? "plain", at: ghost }}
      {above}
      {onmove}
      {onfinish}
      onleave={() => go("/rivals/duels")}
    />
  {:else if podium}
    <Page ground="pink" here="rivals" {title} name={m.rivals_duels()} {lead} told={ended} over>
      <Flight people={podium} label={m.rivals_duels()} />
    </Page>
  {:else if row && seen}
    <Page ground="pink" here="rivals" {title} name={m.rivals_duels()} {lead}>
      <Track {lanes} size="large" label={m.rivals_duels()} />
      {#if seen.state === "answer" && (doing === "open" || doing === "again")}
        {#if hands.typing}<SpaceBar alone label={m.rivals_begin()} onpress={() => (doing = "typing")} />
        {:else}<p>{m.rivals_touch()}</p>{/if}
      {:else}
        {#if seen.state === "wait" && !row.to}<Share path="/duel/{code}" />{/if}
        {@render home()}
      {/if}
    </Page>
  {:else}
    <div class="battuta pink wait" aria-busy="true"><Header here="rivals" /></div>
  {/if}
</Gate>

<style>
  .wait {
    min-height: var(--height);
  }

  .ended {
    margin-top: calc(22 * var(--d));
  }

  /* The ball jumps up to here. */
  .above {
    margin-bottom: 1.5rem;
  }
</style>
