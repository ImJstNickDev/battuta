<script lang="ts">
  import { named } from "../../app/names";
  import { inPercent } from "../../app/numbers";
  import Page from "../../app/Page.svelte";
  import { go, here, hold } from "../../app/router.svelte";
  import { bookmarkOf, loadBook, progressOf } from "../../learn/books";
  import { branchPathOf } from "../../learn/path";
  import type { Branch, Course } from "../../learn/types";
  import { keyboard } from "../../look/keyboard.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import Band from "../free/Band.svelte";
  import Flight from "./Flight.svelte";
  import { comes } from "./parts";
  import { familiesOf, followed } from "./place";

  const path = $derived(app.path);
  const mine = $derived(new Set(path && followed(path.course, app.runs)));

  async function choose(course: Course, { id, book }: Branch): Promise<void> {
    const before = here().path;
    // If it fails, the page of the book asks for it again, and says what went wrong.
    if (book) await hold(comes(book)).catch(() => {});
    // They have gone somewhere else meanwhile.
    if (here().path !== before) return;
    app.set("branch", { ...app.settings.branch, [course.language]: id });
    go("/");
  }

  const isOver = (course: Course, branch: Branch): boolean => {
    if (!branch.book) return branchPathOf(course, branch, app.runs, app.events)?.finished ?? true;
    // Only the book knows where it ends, and it is still to be read.
    return false;
  };

  /** What the space bar opens: the branch of the last time, another one that has begun, or the first new one. */
  const next = $derived.by(() => {
    if (!path?.finished) return undefined;
    const { course } = path;
    const last = course.branches.find(({ id }) => id === app.settings.branch[course.language]);
    return [...(last ? [last] : []), ...mine, ...course.branches].find((one) => !isOver(course, one));
  });

  /** Where somebody is in a branch, in a few words. */
  async function placeIn(course: Course, branch: Branch): Promise<string> {
    if (branch.book) {
      const mark = bookmarkOf(branch.book, app.runs);
      const book = await loadBook(branch.book, mark);
      const { share, chapter } = progressOf(book, mark);
      if (share >= 1) return m.path_book_done();
      const { chapterName } = await import("./book");
      return m.path_book_where({ chapter: chapterName(book, chapter), share: inPercent(share) });
    }
    const own = branchPathOf(course, branch, app.runs, app.events);
    if (!own || own.finished) return m.path_branch_done();
    return m.path_branch_at({ number: own.unit.number, all: branch.units.length });
  }

  /** What a branch is, or how long it is for whoever cannot begin it yet. */
  const says = ({ reason, units }: Branch, open: boolean): string => {
    if (reason) return named(reason);
    return open ? "" : m.path_branch_long({ units: units.length });
  };
</script>

{#if path}
  {@const { course, finished } = path}
  {@const families = familiesOf(course)}
  {@const alone = families.filter(({ branches }) => branches.length === 1)}
  {#snippet flight(title: string, branches: readonly Branch[])}
    {@const wide = branches.some(({ reason }) => reason)}
    {#snippet links()}
      {#if branches.some(({ book }) => book)}<TextButton label={m.path_book_own()} href="/free/text" />{/if}
    {/snippet}
    <Flight {title} {links} count={branches.length} across={Math.max(4, branches.length)} least={wide ? 10 : 7} lines={wide && !finished ? 4 : 2}>
      {#snippet step(index)}
        {@const branch = branches[index]}
        {#if branch}
          {@const begun = mine.has(branch)}
          {#snippet words()}
            <b><Upright text={named(branch.names)} /></b>
            {#if begun}{#await placeIn(course, branch) then text}<span><Upright {text} /></span>{/await}
            {:else}<span><Upright text={says(branch, finished)} /></span>{/if}
          {/snippet}
          {#if finished}
            <button type="button" class="block" class:done={begun} onclick={() => choose(course, branch)}>{@render words()}</button>
          {:else}<div class="block">{@render words()}</div>{/if}
        {/if}
      {/snippet}
    </Flight>
  {/snippet}

  <Page ground="mint" here="path" title={finished ? m.path_choose() : m.path_end()}>
    {#snippet told()}
      <p>
        {#if !finished}{m.path_locked()}
        {:else if mine.size > 0}{m.path_choose_more()}
        {:else}{m.path_choose_first()}{/if}
        <TextButton label={m.path_whole()} href="/path" />
      </p>
      {#if !finished}
        <div class="back"><SpaceBar alone label={keyboard.here ? m.path_back() : m.path_back_touch()} onpress={() => go("/")} /></div>
      {/if}
    {/snippet}
    {#if next}
      <div class="band">
        <Band label={mine.has(next) ? m.free_go_on() : m.free_go()} onpress={() => choose(course, next)}>
          <h2>{named(next.names)}</h2>
          <p>
            {#if mine.has(next)}{#await placeIn(course, next) then text}{text}{/await}
            {:else}{says(next, false)}{/if}
          </p>
        </Band>
      </div>
    {/if}
    {@render flight(m.path_themes(), alone.flatMap(({ branches }) => branches))}
    {#each families.filter((family) => !alone.includes(family)) as { id, names, branches } (id)}
      {@render flight(named(names), branches)}
    {/each}
  </Page>
{/if}

<style>
  /* The ball stays clear of the title. */
  .band {
    margin-top: calc(24 * var(--d));
  }

  .back {
    margin-top: calc(18 * var(--d));
  }
</style>
