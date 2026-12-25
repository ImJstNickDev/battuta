<script lang="ts" module>
  import { m } from "../paraglide/messages";

  export type Section = "path" | "ranks" | "rivals" | "free" | "shop" | "me" | "settings" | "admin";

  /** Those where somebody plays. */
  export const SECTIONS = [
    { id: "path", href: "/", name: m.path_name },
    { id: "ranks", href: "/ranks", name: m.ranks_name },
    { id: "rivals", href: "/rivals", name: m.rivals_name },
    { id: "free", href: "/free", name: m.free_name },
    { id: "shop", href: "/shop", name: m.shop_name },
  ] as const;
</script>

<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import { calm } from "../look/stairs";
  import Way from "../look/Way.svelte";
  import { app } from "../state/app.svelte";
  import { levelName } from "./levels";
  import { show, theNews } from "./network.svelte";
  import { inFigures } from "./numbers";
  import { isComing } from "./router.svelte";

  interface Props {
    /** The section that is open. */
    here?: Section | undefined;
    /** The page is on its way: until it is here nothing can be pressed, or the press would be lost. */
    waiting?: boolean;
    /** In place of the sections, while there is still nowhere to go. */
    aside?: Snippet | undefined;
  }

  const { here, waiting = false, aside }: Props = $props();

  // Nobody has read anything on a page that is still on its way.
  onMount(() => (waiting ? undefined : show()));

  const slow = $derived(waiting || isComing());
  const me = $derived(app.info?.me);
  /** A page that nobody knows yet may have something else here. */
  const bare = $derived(aside || (waiting && !here));
  /** Before signing in there is nowhere to go. */
  const open = $derived(!bare && app.ready && (!app.info || (!app.info.setup && (app.info.guests || me))));

  const name = $derived.by(() => {
    const letters = [...(me?.name ?? m.me_name())];
    return letters.length > 18 ? `${letters.slice(0, 17).join("").trimEnd()}…` : letters.join("");
  });

  /** On the first day there is nothing to count. */
  const facts = $derived.by(() => {
    if (!open || app.runs.length === 0) return undefined;
    const { level, wallet, streak, settings } = app;
    const title = levelName(level.name, settings.form);
    const points = m.app_points({ count: wallet.balance, points: inFigures(wallet.balance) });
    const days = m.app_streak({ count: streak.days, days: inFigures(streak.days) });
    return {
      ...(settings.level && {
        level: level.number > 0 ? m.app_level({ name: title, level: level.number }) : title,
        share: level.share,
      }),
      // With a wrong clock nobody knows how many they are.
      more: streak.days > 0 && !app.ahead ? `${points}, ${days}` : points,
    };
  });
</script>

{#snippet link(id: Section, href: string, name: string, room = "")}
  <a class={room} href={waiting ? undefined : href} aria-current={here === id ? "page" : undefined}>
    {name}{#if id === "rivals" && me?.duels}<i></i><span class="unseen">, {m.app_duels({ count: me.duels })}</span>{/if}
  </a>
{/snippet}

<header>
  <div class="name" class:waiting={slow} class:still={slow && calm()} role="img" aria-label="Battuta">batt<span>u</span>ta</div>
  {#if aside}<div class="aside">{@render aside()}</div>{/if}
  {#if open}
    <nav aria-label={m.app_sections()}>
      {#each SECTIONS as { id, href, name } (id)}{@render link(id, href, name())}{/each}
    </nav>
    {#if me && me.role !== "user"}{@render link("admin", "/admin", m.admin_name(), "side wide")}{/if}
    {@render link("settings", "/settings", m.settings_name(), "side")}
    <a class="person" class:full={facts} href={waiting ? undefined : "/me"} aria-current={here === "me" ? "page" : undefined}>
      <span><b>{name}</b>{#if facts?.level}, {facts.level}{/if}</span>
      {#if facts?.share !== undefined}<Way share={facts.share} />{/if}
      {#if facts}<span class="more">
          <!-- Its drawing comes on its own: nobody has a rank on the first day. No page is lost without it. -->
          {#if app.rank.standing}{#await import("./Rank.svelte") then { default: Rank }}<Rank standing={app.rank.standing} />{:catch}{/await}{/if}
          {facts.more}
        </span>{/if}
    </a>
  {:else if app.ready && !bare}
    <!-- Whoever may read only this page finds the way in. -->
    <a class="person" href={waiting ? undefined : "/login"}>{m.account_in()}</a>
  {/if}
  <!-- The frame says it aloud. -->
  {#if theNews()}<p class="news" aria-hidden="true">{theNews()}</p>{/if}
</header>

<style>
  header {
    /* The size of the news. */
    --said: max(1.125rem, calc(20 * var(--d)));

    position: relative;
    z-index: 3;
    display: flex;
    flex-wrap: wrap;
    gap: 0 3rem;
    align-items: center;
    min-height: 4.5rem;
    padding: 0 var(--margin);
  }

  .name {
    font-size: 2rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1;
  }

  /* The ball rests on the u. */
  .name span {
    position: relative;
  }

  .name span::before {
    position: absolute;
    bottom: 0.67em;
    left: calc(50% - 0.18em);
    width: 0.36em;
    height: 0.36em;
    border-radius: 50%;
    background: var(--you);
    content: "";
  }

  /* Somebody waits for an answer: they stand on the word, as on the step of the challenges. */
  nav a {
    position: relative;
  }

  nav i {
    position: absolute;
    bottom: calc(100% - 0.375rem);
    left: 50%;
    width: 0.625rem;
    height: 0.625rem;
    margin-left: -0.3125rem;
    border-radius: 50%;
    background: var(--ink);
  }

  /* It beats for as long as somebody waits. */
  .waiting span::before {
    animation: beat 1s infinite;
  }

  @keyframes beat {
    50% {
      transform: translateY(-60%);
      animation-timing-function: ease-in;
    }

    from {
      animation-timing-function: ease-out;
    }
  }

  /* Without the ball something else has to say it. */
  .still span::before {
    animation: none;
  }

  .still::after {
    position: absolute;
    content: "…";
  }

  nav {
    display: flex;
    gap: 0 2rem;
  }

  a {
    align-content: center;
    min-width: var(--finger);
    min-height: var(--finger);
    padding: 0.375rem 0;
    text-decoration: none;
  }

  a:hover {
    text-decoration: underline 2px;
    text-underline-offset: 0.3em;
  }

  a[aria-current] {
    font-weight: 800;
  }

  /* The first one takes what is left. */
  nav + .side {
    margin-left: auto;
  }

  .aside {
    display: flex;
    flex-wrap: wrap;
    justify-content: end;
    gap: 0 1.75rem;
    margin-left: auto;
  }

  /* It is also one step away, from the page of the person. */
  @media (max-width: 1559px) {
    .wide {
      display: none;
    }

    .wide + .side {
      margin-left: auto;
    }
  }

  @media (max-width: 480px) {
    .aside {
      gap: 0 1.125rem;
      font-size: 1rem;
    }
  }

  .person {
    display: grid;
    line-height: 1.2;
  }

  /* All on one line: a long name takes two. */
  @media (min-width: 1180px) {
    header {
      flex-wrap: nowrap;
    }

    nav,
    .side {
      flex: none;
    }
  }

  @media (max-width: 1399px) {
    header {
      gap: 0 2rem;
    }

    nav {
      gap: 0 1.25rem;
    }
  }

  .person:not([aria-current]) b {
    font-weight: 700;
  }

  .more {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.75rem;
    align-items: center;
    font-weight: 500;
  }

  /* How far the next level is. */
  .person :global(.bar) {
    --thick: 0.5rem;

    margin: 0.125rem 0;
  }

  /* A band from the edge of the window, as the line that is typed. */
  .news {
    position: relative;
    z-index: 0;
    width: fit-content;
    max-width: 100%;
    margin-bottom: 0.25rem;
    padding: 0.3em 1.5em 0.3em 0;
    color: var(--on-done);
    font-size: var(--said);
    font-weight: 600;
    line-height: 1.2;
  }

  .news::before {
    position: absolute;
    z-index: -1;
    inset: 0 0 0 calc(-1 * var(--margin) - 4rem);
    background: var(--done);
    content: "";
    transform: skewX(var(--lean));
  }

  /* Names and points stay on their line, and the page makes room below them. */
  @media (min-width: 1180px) {
    header:has(.news) {
      padding-bottom: calc(2.2 * var(--said));
    }

    .news {
      position: absolute;
      bottom: 0;
      left: var(--margin);
      margin: 0;
    }
  }

  @media (max-width: 1179px) {
    header {
      gap: 0 1.25rem;
      padding-block: 0.875rem 0.5rem;
    }

    .name {
      font-size: 1.5rem;
    }

    .side,
    .person {
      font-size: 1.0625rem;
    }

    .side {
      margin-left: auto;
    }

    nav {
      flex-wrap: wrap;
      order: 1;
      gap: 0 1.25rem;
      width: 100%;
    }

    .news {
      order: 2;
    }
  }

  @media (pointer: coarse) {
    header {
      padding-block: 0.25rem;
    }
  }

  /* All five on one line of a phone. */
  @media (max-width: 480px) {
    nav {
      gap: 0 0.625rem;
      justify-content: space-between;
      font-size: 1.0625rem;
    }

    nav a {
      padding: 0.25rem 0;
    }

    .person {
      order: 2;
      width: 100%;
      text-wrap: balance;
    }
  }

  /* Here they need two lines, and nobody stays alone on the second one. */
  @media (max-width: 349px) {
    nav {
      display: grid;
      grid-template-columns: repeat(3, auto);
      gap: 0 1.5rem;
      justify-content: start;
    }
  }
</style>
