<script lang="ts">
  import { inPercent } from "../../app/numbers";
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import { bookmarkOf, loadBook, progressOf } from "../../learn/books";
  import { branchPathOf } from "../../learn/path";
  import type { Branch, Course } from "../../learn/types";
  import TextButton from "../../look/TextButton.svelte";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { named } from "./items";
  import { familiesOf, followed } from "./place";

  const path = $derived(app.path);
  const mine = $derived(new Set(path && followed(path.course, app.runs)));

  function choose(course: Course, { id }: Branch): void {
    app.set("branch", { ...app.settings.branch, [course.language]: id });
    go("/");
  }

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

  /** What a press does, or how long the branch is for whoever cannot begin it yet. */
  function says(course: Course, branch: Branch, open: boolean): string {
    if (!open) return m.path_branch_long({ units: branch.units.length });
    if (!mine.has(branch)) return m.path_branch_go();
    return branchPathOf(course, branch, app.runs, app.events)?.finished ? m.path_branch_open() : m.path_branch_on();
  }
</script>

{#snippet block(course: Course, branch: Branch, open: boolean, label: string, family: string)}
  {@const begun = mine.has(branch)}
  {#snippet words()}
    <span class="name"><Upright text={label || says(course, branch, open)} /></span>
    {#if begun}
      {#await placeIn(course, branch) then text}<span class="place"><Upright {text} /></span>{/await}
    {:else if branch.book && branch.reason}<span class="place"><Upright text={named(branch.reason)} /></span>{/if}
  {/snippet}
  {#if open}
    <button
      type="button"
      class="block"
      class:begun
      class:book={branch.book}
      aria-describedby={label ? undefined : family}
      onclick={() => choose(course, branch)}>{@render words()}</button
    >
  {:else}<div class="block" class:book={branch.book}>{@render words()}</div>{/if}
{/snippet}

{#if path}
  {@const { course, finished } = path}
  <Page ground="mint" here="path" title={finished ? m.path_choose() : m.path_end()}>
    {#snippet told()}
      <p>
        {#if !finished}{m.path_locked()}
        {:else if mine.size > 0}{m.path_choose_more()}
        {:else}{m.path_choose_first()}{/if}
        <TextButton label={m.path_whole()} href="/path" />
      </p>
    {/snippet}
    <ul class="families">
      {#each familiesOf(course) as { id, names, reason, branches } (id)}
        <li>
          <div>
            <h2 {id}>{named(names)}</h2>
            {#if reason}<p>{named(reason)}</p>{/if}
          </div>
          <div class="blocks">
            {#each branches as branch (branch.id)}
              {@render block(course, branch, finished, branch.family ? named(branch.names) : "", id)}
            {/each}
          </div>
        </li>
      {/each}
    </ul>
  </Page>
{/if}

<style>
  .families {
    display: grid;
    gap: calc(32 * var(--d));
  }

  .families > li {
    display: grid;
    grid-template-columns: minmax(0, 24rem) minmax(0, 1fr);
    gap: 0.75rem 3rem;
    align-items: start;
  }

  h2 {
    font-size: max(1.75rem, calc(34 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }

  .blocks {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .block {
    display: grid;
    align-content: center;
    min-width: 9rem;
    max-width: 100%;
    min-height: 3.75rem;
    padding: 0.5rem 1.25rem;
    background: var(--later);
    line-height: 1.2;
    transform: skewX(var(--lean));
  }

  /* Its name comes with a sentence: two fill a row. */
  .book {
    flex: 1 1 24rem;
  }

  button:hover {
    background: color-mix(in oklab, var(--later), var(--ink) 14%);
  }

  .begun {
    background: var(--done);
    color: var(--on-done);
  }

  .begun:hover {
    background: color-mix(in oklab, var(--done), var(--on-done) 16%);
  }

  .name {
    font-weight: 700;
  }

  .place {
    font-size: 1.0625rem;
  }

  @media (max-width: 860px) {
    .families > li {
      grid-template-columns: minmax(0, 1fr);
    }

    /* The corners that lean out. */
    .blocks {
      margin-inline: 1rem;
    }
  }
</style>
