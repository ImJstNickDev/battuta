<script lang="ts">
  import "../look/base.css";
  import "../look/theme.css";
  import { type Component, tick, untrack } from "svelte";
  import { toTitle } from "../look/focus";
  import { keyboard } from "../look/keyboard.svelte";
  import SpaceBar from "../look/SpaceBar.svelte";
  import Stairs from "../look/Stairs.svelte";
  import { wear } from "../look/typeface";
  import Upright from "../look/Upright.svelte";
  import { looksOf, tried, worn } from "../look/worn.svelte";
  import { m } from "../paraglide/messages";
  import { isNew } from "../pages/start/progress";
  import { app } from "../state/app.svelte";
  import { admitted } from "./gate";
  import Header from "./Header.svelte";
  import { inFigures } from "./numbers";
  import Page from "./Page.svelte";
  import { theNews, watch } from "./network.svelte";
  import { follow, go, here, placeOf, readAgain, renew, startAt } from "./router.svelte";
  import type { PageProps } from "./routes";
  import { paint } from "./theme";

  type Shown =
    | ({ Page: Component<PageProps> } & PageProps)
    | { wrong: "lost" | "failed" }
    /** A long past comes to a new device. */
    | { arriving: true };

  /** Milliseconds after which nobody is waiting for the page any more. */
  const QUIET = 3000;

  /** The page on the screen: it stays until the next one is here. */
  let shown = $state.raw<Shown>();
  /** Its address, or that of the question to sign in. */
  let last: string | undefined;
  /** Whoever comes to a new computer is not new: what they have done may still be on its way. */
  const target = $derived(
    admitted(here().path, app.info, app.whole && isNew(app.runs, app.events), app.gone !== undefined),
  );

  /** What is typed there cannot be typed on the glass of a phone. The first key brings the page. */
  const mute = $derived(!keyboard.here && /^\/(?:type\/|ranks\/test$)/u.test(here().path));

  $effect(follow);
  $effect(() => watch(app.online, app.waiting));
  $effect(() => {
    // Before that nobody knows, and the window looks as in the last visit.
    if (app.ready) paint(app.settings, tried.colours);
  });
  $effect(() => void Object.assign(worn, looksOf(app.settings), tried));
  $effect(() => {
    app.open().catch((error: unknown) => {
      console.error(error);
      shown = { wrong: "failed" };
    });
  });

  $effect(() => {
    if (app.arriving) shown = { arriving: true };
  });

  /** What has to be here when the network is not depends on these. */
  const ahead = $derived(
    [app.info?.me?.id, app.path?.unit.id, app.layout?.id, app.settings.branch[app.settings.language], app.online].join(" "),
  );
  $effect(() => {
    if (!app.ready) return undefined;
    void ahead;
    const timer = setTimeout(() => {
      void import("./quiet").then(({ settleDown }) => settleDown()).catch(console.error);
    }, QUIET);
    return () => clearTimeout(timer);
  });

  // An official test that the server has not judged yet is handed in on any page.
  $effect(() => {
    if (app.info?.me && localStorage.getItem("battuta-exam")) {
      void import("../state/tests.svelte").then(({ tests }) => tests.handIn());
    }
  });

  let version: string | undefined;
  $effect(() => {
    const now = app.info?.version;
    if (version && now !== version) renew();
    version ??= now;
  });

  $effect(() => {
    if (!app.ready) return;
    const { path } = here();
    // The question to sign in takes the place of the page, and leaves the address alone.
    if (target && target !== path && target !== "/login") {
      go(target, true);
      return;
    }
    // Nobody loses what they are typing: the question waits for the next page.
    if (target === "/login" && path === last && /^\/(?:type|duel|race)\//u.test(path)) return;
    let left = false;
    untrack(() => void open(target ?? "", () => left));
    return () => (left = true);
  });

  /** Pages have parts of their own, which can be gone too. */
  function onbroken(error: unknown): void {
    console.error(error);
    if (app.online) readAgain();
  }

  function retry(): void {
    // With neither a server nor a worker, reading the page again would leave nothing on the screen.
    const kept = navigator.serviceWorker?.controller;
    if (app.online || kept) location.reload();
    else void open(target ?? "", () => false);
  }

  async function open(path: string, left: () => boolean): Promise<void> {
    const { load, params } = placeOf(path);
    // Letters are measured and titles are read as soon as a page is here: they come with it.
    const dressed = wear(app.settings.typeface);
    let next: Shown = { wrong: "lost" };
    // Firefox gives up the parts that are on their way as soon as somebody leaves the app: that is
    // no failure, and reading the page again would hold them back.
    let leaving = false;
    const leave = () => (leaving = true);
    addEventListener("beforeunload", leave);
    try {
      if (load) next = { Page: (await load()).default as Component<PageProps>, params };
    } catch (error) {
      console.error(error);
      next = { wrong: "failed" };
    }
    await dressed;
    removeEventListener("beforeunload", leave);
    if (left() || (leaving && "wrong" in next)) return;
    if ("wrong" in next && next.wrong === "failed" && app.online && readAgain()) return;
    const first = !shown;
    // Every page has its own, and nobody should read the one of the page before.
    document.title = "Battuta";
    shown = next;
    last = path;
    await tick();
    if (first) return;
    scrollTo(0, startAt());
    // The link that was pressed is gone, unless the new page has already chosen where to begin.
    if (document.activeElement === document.body) toTitle();
  }
</script>

<svelte:window onbeforeunload={(event) => app.loose && event.preventDefault()} />

<!-- One step, and the ball waits on it: the way out of here. -->
{#snippet out(title: string, lead: string, name: string, label: string, onpress: () => void)}
  <Page over ground="sky" {title} {lead}>
    <Stairs count={6} here={0} tempo={60}>
      {#snippet step(index)}
        {#if index === 0}
          <div class="strike">
            <h2 style:--letters={name.length}><Upright text={name} /></h2>
            <p></p>
            <SpaceBar {label} {onpress} />
          </div>
        {/if}
      {/snippet}
    </Stairs>
  </Page>
{/snippet}

{#snippet failed()}
  {@render out(
    m.app_failed(),
    app.online ? m.app_failed_more() : m.app_failed_offline(),
    m.app_retry(),
    m.app_reload(),
    retry,
  )}
{/snippet}

<!-- Always there, whatever the page: who listens hears only what changes in a place that stays. -->
<p class="unseen" role="status">{theNews()}</p>

{#if !shown}
  <!-- Most of the times nobody sees it: it waits for a fifth of a second, on the
       ground of the last visit. -->
  <div class="battuta wait" aria-busy="true">
    <Header waiting />
    <p class="unseen">{m.app_wait()}</p>
  </div>
{:else if "arriving" in shown}
  <Page over ground="sky" title={m.app_arriving()} lead={m.app_arriving_more()}>
    <Stairs count={6} here={0} tempo={60}>
      {#snippet step(index)}
        {#if index === 0}
          <div class="strike">
            <h2 style:--letters="7"><Upright text={inFigures(app.arriving ?? 0)} /></h2>
            <p><Upright text={m.app_arriving_runs({ count: app.arriving ?? 0 })} /></p>
          </div>
        {/if}
      {/snippet}
    </Stairs>
  </Page>
{:else if mute}
  {@render out(m.app_keyboard(), m.app_keyboard_more(), m.path_name(), m.app_home(), () => go("/"))}
{:else if !("wrong" in shown)}
  {#key shown}
    <svelte:boundary onerror={onbroken} {failed}>
      <shown.Page params={shown.params} />
    </svelte:boundary>
  {/key}
{:else if shown.wrong === "failed"}
  {@render failed()}
{:else}
  {@render out(m.app_lost(), m.app_lost_more(), m.path_name(), m.app_home(), () => go("/"))}
{/if}

<style>
  .wait {
    min-height: var(--height);
    animation: appear 1ms 200ms both;
  }

  @keyframes appear {
    from {
      visibility: hidden;
    }
  }
</style>
