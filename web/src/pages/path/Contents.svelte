<script lang="ts" module>
  import type { PageProps } from "../../app/routes";
  import { bookOf } from "./parts";

  const idOf = ({ id = "" }: PageProps["params"]) => id.replace(".", "/");
  /** The page before stays until the book is here. */
  export const ready = async (params: PageProps["params"]) => bookOf(idOf(params));
</script>

<script lang="ts">
  import { bookmarkOf, PAGE, progressOf } from "../../learn/books";
  import { curved, named } from "../../app/names";
  import Out from "../../app/Out.svelte";
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import { hasPart } from "../../learn/content";
  import { usualOf } from "../../learn/path";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { leadOf } from "./book";
  import Chapters from "./Chapters.svelte";

  /** `it.pinocchio`, as in the places of its pages. */
  const { params }: PageProps = $props();
  const name = $derived(params["id"] ?? "");
  const id = $derived(idOf(params));
  const mark = $derived(bookmarkOf(id, app.runs));
  const letters = $derived(usualOf(app.runs, id.split("/")[0] ?? "") * PAGE);
</script>

{#if hasPart(`books/${id}`)}
  {#await bookOf(id) then book}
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
{:else}
  <Out ground="mint" here="path" title={m.path_no_book()} lead={m.path_no_book_more()} name={m.path_branches()} label={m.path_no_book_go()} onpress={() => go("/branches", true)} />
{/if}

<style>
  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem 2rem;
  }
</style>
