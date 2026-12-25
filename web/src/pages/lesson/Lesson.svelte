<script lang="ts">
  import { isWeekly } from "../../game/hard";
  import { untrack } from "svelte";
  import { go, renew } from "../../app/router.svelte";
  import type { PageProps } from "../../app/routes";
  import { AGAIN } from "../../learn/free";
  import { m } from "../../paraglide/messages";
  import { app, type Outcome } from "../../state/app.svelte";
  import type { Advice } from "./advice";
  import { leftAlone } from "./alone";
  import type { Scene } from "./scenes";
  import { taskAt, type Task } from "./task";
import type { Reach } from "./told";
  import Typing, { type Written } from "./Typing.svelte";

  const { params }: PageProps = $props();
  const { place = "" } = $derived(params);

  /** The page of each game comes only with it, and the end while somebody types. */
  const GAMES = {
    rain: () => import("./Rain.svelte"),
    echo: () => import("./Echo.svelte"),
    beat: () => import("./Beat.svelte"),
  };
  const theEnd = () => import("./end");

  interface End {
    readonly task: Task;
    readonly outcome: Outcome;
    readonly advice: Advice | undefined;
    readonly reach: Reach | undefined;
    readonly scenes: readonly Scene[];
    /** Only of a speed test: it has an end of its own. */
    readonly test: ReturnType<Awaited<ReturnType<typeof theEnd>>["testIn"]>;
    readonly parts: Awaited<ReturnType<typeof theEnd>>;
  }

  /** `?duel=Marta`: this text is for a challenge, and its page waits for it. */
  const rival = new URLSearchParams(location.search).get("duel");
  /** Where somebody has come from: the path, or the page where they choose. */
  const home = $derived.by(() => {
    if (rival !== null) return `/rivals/duels?to=${encodeURIComponent(rival)}`;
    if (isWeekly(place)) return "/rivals";
    return /^(?:test|game|code|pairs|text):/u.test(place) ? "/free" : "/";
  });
  const leave = () => go(home, true);

  let end = $state.raw<End>();
  /** Scenes seen after the arrival. */
  let seen = $state(0);
  /** The same place, tried again. */
  let round = $state(0);
  let failed = $state.raw<unknown>();

  $effect(() => {
    // The page of what went wrong is that of the whole app.
    if (failed) throw failed;
  });

  async function prepare(at: string) {
    const task = await taskAt(at);
    if (!task) {
      leave();
      return undefined;
    }
    setTimeout(() => void theEnd().catch(() => {}), 1500);
    const Page = task.game === "text" ? Typing : (await GAMES[task.game]()).default;
    return { task, Page };
  }

  async function finish(task: Task, written: Written): Promise<void> {
    if (task.seconds && leftAlone(written.strokes, task.seconds)) return leave();
    try {
      const outcome = await app.finish({ place: task.place, ...written });
      if (rival !== null) {
        leave();
        return;
      }
      const parts = await theEnd().catch(() => undefined);
      if (!parts) {
        // An update has taken it away. The run is kept, and the path shows its stars.
        if (app.online) renew();
        leave();
        return;
      }
      end = {
        task,
        outcome,
        parts,
        test: parts.testIn(outcome, written.strokes),
        ...(await parts.whatToTell(task, outcome, written.strokes)),
      };
      // In a low window the text was somewhere below.
      scrollTo(0, 0);
    } catch (error) {
      failed = error;
    }
  }

  /** What somebody has chosen at the end, instead of what comes next. */
  let chosen: string | undefined;
  function another(same: boolean): void {
    const base = place.replace(AGAIN, "");
    onjump(same ? `${base}${AGAIN}` : base);
  }
  function onjump(to: string): void {
    chosen = to;
    onnext();
  }

  /** Esc once more, while what was typed is being kept, must not keep it twice. */
  let left = false;
  async function onleave(task: Task, written?: Written): Promise<void> {
    if (left) return;
    left = true;
    try {
      if (written) await app.finish({ place: task.place, ...written });
      leave();
    } catch (error) {
      failed = error;
    }
  }

  function onnext(): void {
    if (!end) return;
    const { task, outcome, scenes, parts } = end;
    if (seen < scenes.length) {
      seen += 1;
      return;
    }
    const after = parts.nextOf(task, outcome);
    const next = chosen ?? after.place;
    chosen = undefined;
    // The place of a book is the same for every page, and so is that of a free text.
    if (next !== place) {
      go(next ? `/type/${next}` : (after.to ?? home), true);
      return;
    }
    [end, seen] = [undefined, 0];
    round += 1;
  }

  function onkeydown({ key, repeat }: KeyboardEvent): void {
    if (key === "Escape" && !repeat && end) leave();
  }
</script>

<svelte:window {onkeydown} />

{#if end}
  {@const { parts, scenes, task, outcome, advice, reach, test } = end}
  {@const scene = scenes[seen - 1]}
  {#key seen}
    {#if scene}<parts.Scene {scene} onpress={onnext} />
    {:else if seen === 0 && test}
      <!-- A challenge is made of the last text that was typed: the page of the rivals knows which. -->
      <parts.TestEnd {...test} {outcome} onagain={another} onleave={leave} onchallenge={app.info?.me ? () => go("/rivals/duels") : undefined} />
    {:else if seen === 0}<parts.Arrival {task} {outcome} {advice} {reach} {onnext} {onjump} onhome={leave} />{/if}
  {/key}
{:else if app.course && app.layout}
  <!-- What is typed changes the path, and must not change the text under the hands. -->
  {#key round}
    {#await untrack(() => prepare(place))}
      {@render waiting()}
    {:then ready}
      {#if ready}
        <ready.Page {...ready.task} onfinish={(written) => finish(ready.task, written)} onleave={(written) => onleave(ready.task, written)} />
      {/if}
    {/await}
  {/key}
{:else}{@render waiting()}{/if}

{#snippet waiting()}
  <main class="battuta sky" aria-busy="true"><p class="unseen">{m.app_wait()}</p></main>
{/snippet}

<style>
  main {
    min-height: var(--height);
  }
</style>
