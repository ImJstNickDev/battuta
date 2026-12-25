<script lang="ts">
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import type { PageProps } from "../../app/routes";
  import { type Book, bookmarkOf, progressOf, readBook } from "../../learn/books";
  import { ownPlace } from "../../learn/own";
  import Ask from "../../look/Ask.svelte";
  import Choice from "../../look/Choice.svelte";
  import Field from "../../look/Field.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import Band from "./Band.svelte";
  import { inPercent } from "./say";
  import { inFigures } from "../../app/numbers";

  const { params }: PageProps = $props();
  const id = $derived(params["id"] ?? "");
  const own = $derived(app.texts.find((one) => one.id === id));

  let book = $state.raw<Book>();
  let missing = $state(false);
  $effect(() => {
    void load(id);
  });
  async function load(wanted: string): Promise<void> {
    const text = await app.textOf(wanted);
    if (text === undefined) missing = true;
    else book = readBook(ownPlace(wanted), "", text);
  }

  const mark = $derived(bookmarkOf(ownPlace(id), app.runs));
  const now = $derived(book && progressOf(book, mark));
  const started = $derived(mark.paragraph + mark.character > 0);
  const finished = $derived(now?.share === 1);
  /** Another chapter, chosen here. */
  let chosen = $state<number>();
  const open = $derived(chosen ?? (finished ? 0 : (now?.chapter ?? 0)));

  /** Without a point it goes on from the last page. */
  const going = $derived(started && !finished && open === now?.chapter);

  function start(): void {
    if (!book) return;
    if (going) go(`/type/${ownPlace(id)}`);
    else {
      const first = book.chapters.slice(0, open).reduce((sum, { count }) => sum + count, 0);
      go(`/type/${ownPlace(id)}.${first}.0`);
    }
  }

  /** The names of the chapters of some books tell the whole story: two lines are enough. */
  const LONG = 36;
  const short = (title: string) =>
    title.length > LONG ? `${title.slice(0, LONG).replace(/[\s\p{P}]+\S*$/u, "")}…` : title;
  const nameOf = (chapter: number) =>
    short(book?.chapters[chapter]?.title ?? "") || m.free_chapter({ number: chapter + 1 });

  const lead = $derived.by(() => {
    if (!own || !book || !now) return "";
    const place = finished
      ? m.free_text_finished()
      : started
        ? m.free_text_at({ share: inPercent(now.share) })
        : m.free_text_new({
            letters: inFigures(book.chapters.reduce((sum, { letters }) => sum + letters, 0)),
          });
    return own.author ? `${m.free_text_by({ author: own.author })} ${place}` : place;
  });

  let naming = $state(false);
  let [title, author] = $state(["", ""]);
  function name(): void {
    if (own) [title, author] = [own.title, own.author];
    naming = !naming;
  }
  async function rename(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    await app.renameText({ id, title: title.trim(), author: author.trim() });
    naming = false;
  }
</script>

{#if own}
  <Page ground="mint" here="free" title={own.title} {lead}>
    {#if missing}<p>{m.free_text_missing()}</p>{/if}
    {#if book}
      <div class="band"><Band label={going ? m.free_go_on() : m.free_go()} onpress={start}>
        <h2>{book.chapters.length > 1 ? nameOf(open) : (book.chapters[0]?.paragraphs[0] ?? "")}</h2>
      </Band></div>
    {/if}
    {#if naming}
      <form onsubmit={rename}>
        <Field label={m.free_title_field()} required maxlength={120} bind:value={title} />
        <Field label={m.free_author_field()} maxlength={120} bind:value={author} />
        <p class="links">
          <button type="submit" class="link">{m.free_save()}</button>
          <TextButton label={m.app_leave()} onpress={name} />
        </p>
      </form>
    {:else}
      <div class="links">
        <TextButton label={m.free_rename()} onpress={name} />
        <Ask
          label={m.free_remove()}
          question={m.free_remove_question({ title: own.title })}
          more={m.free_remove_more()}
          yes={m.free_remove_yes()}
          onyes={async () => {
            await app.dropText(id);
            go("/free", true);
          }}
        />
        <TextButton label={m.free_back()} href="/free" />
      </div>
    {/if}
    {#if book && book.chapters.length > 1}
      <Choice
        label={m.free_chapters()}
        options={book.chapters.map((_, chapter) => ({ value: chapter, label: nameOf(chapter) }))}
        value={open}
        onchoose={(chapter) => (chosen = chapter)}
      />
    {/if}
  </Page>
{:else}
  <Page ground="mint" here="free" title={m.free_text_gone()} lead={m.free_text_gone_more()}>
    <SpaceBar alone label={m.free_back()} onpress={() => go("/free", true)} />
  </Page>
{/if}

<style>
  h2 {
    display: -webkit-box;
    overflow: hidden;
    font-size: max(1.75rem, calc(48 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.03em;
    line-clamp: 2;
    line-height: 1.05;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  /* The ball stays clear of a long title. */
  .band {
    margin-top: calc(40 * var(--d));
  }

  form {
    display: grid;
    gap: 1.25rem;
  }

  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem 2rem;
    align-items: baseline;
  }
</style>
