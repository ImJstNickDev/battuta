<script lang="ts">
  import type { Snippet } from "svelte";
  import { go } from "../../app/router.svelte";
  import { type Book, type Bookmark, pagesIn, progressOf } from "../../learn/books";
  import Choice from "../../look/Choice.svelte";
  import { m } from "../../paraglide/messages";
  import Band from "../free/Band.svelte";
  import { keyboard } from "../../look/keyboard.svelte";
  import { chapterName, pagesFrom, pagesOf, reminderOf } from "./book";

  interface Props {
    book: Book;
    /** Where the last page ended. */
    mark: Bookmark;
    /** Where it is typed: `book:it.pinocchio`, or `text:<id>`. */
    place: string;
    /** Letters of a page. */
    letters: number;
    /** What stands between the white line and the chapters. */
    children?: Snippet;
  }

  const { book, mark, place, letters, children }: Props = $props();

  const now = $derived(progressOf(book, mark));
  const several = $derived(book.chapters.length > 1);
  /** Another chapter, chosen here. */
  let chosen = $state<number>();
  const finished = $derived(now.share === 1);
  const open = $derived(chosen ?? (finished ? 0 : now.chapter));
  /** Without a point it goes on from the last page. */
  const going = $derived(mark.paragraph + mark.character > 0 && !finished && open === now.chapter);
  const pages = $derived(
    going
      ? pagesOf(now, letters)
      : m.path_pages_all({ pages: pagesIn(book.chapters[open]?.letters ?? 0, letters) }),
  );
  /** The first words of a text without chapters, unless they are the title of the page already. */
  const opening = $derived.by(() => {
    const words = book.chapters[0]?.paragraphs[0] ?? "";
    return words.startsWith(book.title.replace(/…$/u, "")) ? "" : words;
  });
  const name = $derived.by(() => {
    if (several) return chapterName(book, open);
    return going ? pagesFrom(book, now, letters) : opening || pages.charAt(0).toUpperCase() + pages.slice(1);
  });
  const more = $derived(
    [several || (!going && opening) ? pages : "", going ? reminderOf(now) : ""].filter(Boolean).join(", "),
  );

  function start(): void {
    const first = book.chapters.slice(0, open).reduce((sum, { count }) => sum + count, 0);
    go(`/type/${place}${going ? "" : `.${first}.0`}`);
  }
</script>

<!-- The page to type now, and every other place to begin from. -->
<div class="band">
  <Band label={!keyboard.here ? "" : going ? m.free_go_on() : m.free_go()} onpress={start}>
    <h2>{name}</h2>
    <p>{more}</p>
  </Band>
</div>
{@render children?.()}
{#if several}
  <!-- Not `--most` on the component: Svelte would write a `style`, which the security policy blocks. -->
  <div class="chapters">
    <Choice
      label={m.free_chapters()}
      options={book.chapters.map((_, chapter) => ({ value: chapter, label: chapterName(book, chapter) }))}
      value={open}
      onchoose={(chapter) => (chosen = chapter)}
    />
  </div>
{/if}

<style>
  h2,
  p {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }

  /* What hangs below the last line, in a typeface for titles, is cut with the third one. */
  h2 {
    padding-bottom: 0.25em;
    margin-bottom: -0.2em;
  }

  /* The last words are the ones that say where. */
  p {
    -webkit-line-clamp: 3;
    line-clamp: 3;
  }

  .chapters {
    --most: none;
  }

  /* The ball stays clear of a long title. */
  .band {
    margin-top: calc(40 * var(--d));
  }
</style>
