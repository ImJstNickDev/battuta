<script lang="ts">
  import "../look/base.css";
  import "../look/theme.css";
  import { type Component, tick, untrack } from "svelte";
  import { toTitle } from "../look/focus";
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
  import Page from "./Page.svelte";
  import { theNews, watch } from "./network.svelte";
  import { follow, go, here, placeOf, renew, startAt } from "./router.svelte";
  import type { PageProps } from "./routes";
  import { paint } from "./theme";

  type Shown = ({ Page: Component<PageProps> } & PageProps) | { wrong: "lost" | "failed" };

  /** The page on the screen: it stays until the next one is here. */
  let shown = $state.raw<Shown>();
  /** Its address, or that of the question to sign in. */
  let last: string | undefined;
  const target = $derived(
    admitted(here().path, app.info, isNew(app.runs, app.events), app.gone !== undefined),
  );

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
    // After an update the parts of the old app are gone: the address, read again, brings the new
    // ones. Once: the history remembers that it has been tried.
    if ("wrong" in next && next.wrong === "failed" && app.online && !history.state?.again) {
      history.replaceState({ ...history.state, again: true }, "");
      location.reload();
      return;
    }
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
    () => location.reload(),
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
{:else if !("wrong" in shown)}
  {#key shown}
    <svelte:boundary onerror={(error) => console.error(error)} {failed}>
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
