<script lang="ts">
  import { named } from "../../app/names";
  import { bookmarkOf, PAGE, progressOf } from "../../learn/books";
  import { usualOf } from "../../learn/path";
  import type { Branch, Course } from "../../learn/types";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { chaptersOf, leadOf } from "./book";
  import Contents from "./Contents.svelte";
  import Followed from "./Followed.svelte";
  import { bookOf } from "./parts";
  import Scene from "./Scene.svelte";
  import ViewWord from "./ViewWord.svelte";
  import Week from "./Week.svelte";

  interface Props {
    course: Course;
    branch: Branch;
    book: string;
  }

  const { course, branch, book: id }: Props = $props();

  const name = $derived(id.replace("/", "."));
  const mark = $derived(bookmarkOf(id, app.runs));
  const place = $derived(`book:${name}.${mark.paragraph}.${mark.character}`);
  const letters = $derived(usualOf(app.runs, course.language) * PAGE);
</script>

{#await bookOf(id) then book}
  {@const now = progressOf(book, mark)}
  {#snippet told()}
    {#if book.note && now.share === 0}<p>{named(book.note)}</p>{/if}
    <p class="words">
      <span>{leadOf(book, mark)}</span>
      <TextButton label={m.path_contents()} href="/book/{name}" />
      <TextButton label={m.path_branches()} href="/branches" />
      <ViewWord />
    </p>
    <Followed {course} />
    <Week streak={app.streak} />
  {/snippet}
  {#if now.share < 1}
    <Scene title={named(branch.names)} {told} row={chaptersOf(book, now, letters, place)} way={branch.id} unit={now.chapter + 1} />
  {:else}<Contents params={{ id: name }} />{/if}
{/await}

<style>
  .words {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.5rem;
    align-items: baseline;
  }
</style>
