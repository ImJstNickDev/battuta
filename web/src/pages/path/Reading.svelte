<script lang="ts">
  import { bookmarkOf, loadBook, progressOf } from "../../learn/books";
  import type { Branch, Course } from "../../learn/types";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import Followed from "./Followed.svelte";
  import { chaptersOf, named, shareOf } from "./items";
  import Scene from "./Scene.svelte";
  import ViewWord from "./ViewWord.svelte";
  import Week from "./Week.svelte";

  interface Props {
    course: Course;
    branch: Branch;
    book: string;
  }

  const { course, branch, book: id }: Props = $props();

  const mark = $derived(bookmarkOf(id, app.runs));
  const place = $derived(`book:${id.replace("/", ".")}.${mark.paragraph}.${mark.character}`);
</script>

{#await loadBook(id, mark) then book}
  {@const { share, chapter } = progressOf(book, mark)}
  {#snippet told()}
    <p class="words">
      <span>{share < 1 ? m.path_book_by({ author: book.author.replace(/ \(.*/u, "") }) : m.path_book_done()}</span>
      <TextButton label={m.path_branches()} href="/branches" />
      <ViewWord />
    </p>
    <Followed {course} />
    <Week streak={app.streak} />
  {/snippet}
  <Scene title={named(branch.names)} {told} row={chaptersOf(book, chapter, m.path_book_behind({ share: shareOf(share) }), share < 1 ? place : undefined)} way={branch.id} unit={chapter + 1} />
{/await}

<style>
  .words {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.5rem;
    align-items: baseline;
  }
</style>
