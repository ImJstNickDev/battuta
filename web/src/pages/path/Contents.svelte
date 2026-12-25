<script lang="ts">
  import Page from "../../app/Page.svelte";
  import type { PageProps } from "../../app/routes";
  import { bookmarkOf, loadBook, PAGE, progressOf } from "../../learn/books";
  import { usualOf } from "../../learn/path";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { leadOf } from "./book";
  import Chapters from "./Chapters.svelte";
  import { curved, named } from "./items";

  /** `it.pinocchio`, as in the places of its pages. */
  const { params }: PageProps = $props();
  const name = $derived(params["id"] ?? "");
  const id = $derived(name.replace(".", "/"));
  const mark = $derived(bookmarkOf(id, app.runs));
  const letters = $derived(usualOf(app.runs, id.split("/")[0] ?? "") * PAGE);
</script>

{#await loadBook(id, mark) then book}
  <Page ground="mint" here="path" title={curved(book.title)} lead={leadOf(book, mark)}>
    {#snippet told()}
      {#if book.note}<p>{named(book.note)}</p>{/if}
    {/snippet}
    <Chapters {book} {mark} {letters} place="book:{name}">
      <div class="links">
        <TextButton label={m.path_branches()} href="/branches" />
        {#if progressOf(book, mark).share < 1}<TextButton label={m.lesson_to_path()} href="/" />{/if}
      </div>
    </Chapters>
  </Page>
{/await}

<style>
  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem 2rem;
  }
</style>
