<script lang="ts">
  import "../look/base.css";
  import "../look/theme.css";
  import { type Component, tick, untrack } from "svelte";
  import { toTitle } from "../look/focus";
  import { keyboard } from "../look/keyboard.svelte";
  import Stairs from "../look/Stairs.svelte";
  import { wear } from "../look/typeface";
  import Upright from "../look/Upright.svelte";
  import { looksOf, tried, worn } from "../look/worn.svelte";
  import { m } from "../paraglide/messages";
  import { isNew } from "../pages/start/progress";
  import { rememberedInfo } from "../api/client";
  import { app } from "../state/app.svelte";
  import { admitted } from "./gate";
  import Out from "./Out.svelte";
  import { inFigures } from "./numbers";
  import Page from "./Page.svelte";
  import { theNews, watch } from "./network.svelte";
  import {
    follow,
    go,
    here,
    hold,
    isComing,
    isLeaving,
    placeOf,
    readAgain,
    renew,
    startAt,
    STAYS,
  } from "./router.svelte";
  import type { PageProps } from "./routes";
  import Wait from "./Wait.svelte";
  import { paint } from "./theme";

  type Shown =
    | ({ Page: Component<PageProps> } & PageProps)
    | { wrong: "lost" | "failed" }
    /** A long past comes to a new device. */
    | { arriving: true };

  /** Milliseconds after which nobody is waiting for the page any more. */
  const QUIET = 3000;
  /** Milliseconds that anybody waits without asking why. */
  const SOON = 1000;

  /** The page on the screen: it stays until the next one is here. */
  let shown = $state.raw<Shown>();
  /** Its address, or that of the question to sign in. Nothing while another page has to come. */
  let last: string | undefined;
  /** Whoever it is for, unless they are a guest. */
  let whose: number | undefined;
  const me = $derived(app.info?.me?.id);
  /** Whoever comes to a new computer is not new: what they have done may still be on its way. */
  const target = $derived(
    admitted(here().path, app.info, app.whole && isNew(app.runs, app.events), app.gone !== undefined) ?? "",
  );
  /** Nobody loses what they are typing, whoever signs in or out meanwhile, or the stars for it. */
  const isTyping = () =>
    here().path === last && (last.startsWith("/type/") || document.querySelector(".lesson") !== null);

  /** What is typed there cannot be typed on the glass of a phone. The first key brings the page. */
  const mute = $derived(!keyboard.here && /^\/(?:type\/|ranks\/test$)/u.test(here().path));

  $effect(follow);
  $effect(() => watch(app.online, app.waiting));
  $effect(() => {
    // Before that nobody knows, and the window looks as in the last visit.
    if (app.ready) paint(app.settings, tried.colours);
  });
  $effect(() => void Object.assign(worn, looksOf(app.settings), tried));
  // On a slow network each answer takes a third of a second: the page where a first visit begins, as
  // a rule, is on its way together with the one that says who is here.
  if (!rememberedInfo() && here().path === "/") placeOf("/start").load?.().catch(() => {});
  $effect(() => {
    app.open().catch((error: unknown) => {
      console.error(error);
      shown = { wrong: "failed" };
    });
  });

  // A short past is here at once: a page for it would only flash.
  const arriving = $derived(app.arriving !== undefined);
  $effect(() => {
    if (!arriving) return undefined;
    const timer = setTimeout(() => {
      if (!isTyping()) void show({ arriving: true });
    }, SOON);
    return () => clearTimeout(timer);
  });

  /** What has to be here when the network is not depends on these. */
  const ahead = $derived(
    [me, app.path?.unit.id, app.layout?.id, app.settings.branch[app.settings.language], app.online].join(" "),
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
      void import("../state/tests.svelte").then(({ tests }) => tests.handIn()).catch(console.error);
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
    // The question waits for the next page.
    if (target === "/login" && isTyping()) return;
    // A page that is here already stays, but what somebody was typing goes to nobody else.
    if (target === last && (whose === me || !whose)) return;
    [last, whose] = [undefined, me];
    let left = false;
    untrack(() => void hold(open(target, () => left)));
    return () => (left = true);
  });

  // What was missing only because there was no network comes by itself when that is back.
  $effect(() => {
    if (!app.ready || !app.online) return;
    untrack(() => shown && "wrong" in shown && shown.wrong === "failed" && again());
  });

  function again(): void {
    const path = target;
    void open(path, () => path !== target);
  }

  /** Pages have parts of their own, which can be gone too. */
  function onbroken(error: unknown): void {
    console.error(error);
    if (isLeaving()) setTimeout(onbroken, STAYS, error);
    else if (!app.online || !readAgain()) shown = { wrong: "failed" };
  }

  function retry(): void {
    // With neither a server nor a worker, reading the page again would leave nothing on the screen.
    const kept = navigator.serviceWorker?.controller;
    if (app.online || kept) location.reload();
    else again();
  }

  async function open(path: string, left: () => boolean): Promise<void> {
    const { load, params } = placeOf(path);
    // Letters are measured and titles are read as soon as a page is here: they come with it.
    const dressed = wear(app.settings.typeface);
    let next: Shown = { wrong: "lost" };
    try {
      if (load) {
        const page = await load();
        // If it fails, the page asks for it again, and says what went wrong.
        await page.ready?.(params).catch(() => {});
        next = { Page: page.default as Component<PageProps>, params };
      }
    } catch (error) {
      console.error(error);
      next = { wrong: "failed" };
    }
    await dressed;
    if (left()) return;
    if (isLeaving() && "wrong" in next) {
      setTimeout(() => left() || void open(path, left), STAYS);
      return;
    }
    if ("wrong" in next && next.wrong === "failed" && app.online && readAgain()) return;
    await show(next, path);
  }

  async function show(next: Shown, path?: string): Promise<void> {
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

{#snippet failed()}
  <Out
    ground="sky"
    title={m.app_failed()}
    lead={app.online ? m.app_failed_more() : m.app_failed_offline()}
    name={m.app_retry()}
    label={m.app_reload()}
    onpress={retry}
  />
{/snippet}

<!-- Until the facts of somebody are here, the header would name whoever was here before. -->
{#snippet aside()}{/snippet}

<!-- Always there, whatever the page: who listens hears only what changes in a place that stays. -->
<div class="unseen" aria-live="polite" aria-atomic="true">{isComing() ? m.app_wait() : theNews()}</div>

{#if !shown}
  <Wait />
{:else if "arriving" in shown}
  <!-- Once all of them are here, it waits for the next page. -->
  {@const count = app.arriving ?? app.runs.length}
  <Page over ground="sky" title={m.app_arriving()} lead={m.app_arriving_more()} {aside}>
    <Stairs count={6} here={0} tempo={60}>
      {#snippet step(index)}
        {#if index === 0}
          <div class="strike">
            <h2 style:--letters="7"><Upright text={inFigures(count)} /></h2>
            <p><Upright text={m.app_arriving_runs({ count })} /></p>
          </div>
        {/if}
      {/snippet}
    </Stairs>
  </Page>
{:else if mute}
  <Out ground="sky" title={m.app_keyboard()} lead={m.app_keyboard_more()} name={m.path_name()} label={m.app_home()} onpress={() => go("/")} />
{:else if !("wrong" in shown)}
  {#key shown}
    <!-- Not its own `failed`: when a promise breaks the page, what that shows never gets its size. -->
    <svelte:boundary onerror={onbroken}>
      <shown.Page params={shown.params} />
    </svelte:boundary>
  {/key}
{:else if shown.wrong === "failed"}
  {@render failed()}
{:else}
  <Out ground="sky" title={m.app_lost()} lead={m.app_lost_more()} name={m.path_name()} label={m.app_home()} onpress={() => go("/")} />
{/if}
