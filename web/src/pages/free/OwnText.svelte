<script lang="ts">
  import Out from "../../app/Out.svelte";
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import type { PageProps } from "../../app/routes";
  import { type Book, bookmarkOf, PAGE, readBook } from "../../learn/books";
  import { type Kept, ownPlace } from "../../learn/own";
  import { usualOf } from "../../learn/path";
  import Ask from "../../look/Ask.svelte";
  import Field from "../../look/Field.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { leadOf } from "../path/book";
  import Chapters from "../path/Chapters.svelte";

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
  const letters = $derived(usualOf(app.runs, app.settings.language) * PAGE);
  const lead = $derived(own && book ? leadOf({ ...book, author: own.author }, mark) : "");

  let naming = $state(false);
  let [title, author] = $state(["", ""]);
  function rename(): void {
    if (own) [title, author] = [own.title, own.author];
    naming = !naming;
  }
  async function save(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    await app.renameText({ id, title: title.trim(), author: author.trim() });
    naming = false;
  }
</script>

{#if own}
  <Page ground="mint" here="free" title={own.title} {lead}>
    {#if missing}<p>{m.free_text_missing()}</p>{/if}
    {#if book}
      <Chapters book={{ ...book, title: own.title }} {mark} {letters} place={ownPlace(id)}>{@render names(own)}</Chapters>
    {:else}{@render names(own)}{/if}
  </Page>
{:else}
  <Out
    ground="mint"
    here="free"
    title={m.free_text_gone()}
    lead={m.free_text_gone_more()}
    name={m.free_name()}
    label={m.free_text_gone_go()}
    onpress={() => go("/free", true)}
  />
{/if}

{#snippet names({ title: name }: Kept)}
    {#if naming}
      <form onsubmit={save} {@attach (form) => form.querySelector("input")?.focus()}>
        <Field label={m.free_title_field()} required maxlength={120} bind:value={title} />
        <Field label={m.free_author_field()} maxlength={120} bind:value={author} />
        <p class="links">
          <button type="submit" class="link">{m.free_save()}</button>
          <TextButton label={m.app_leave()} onpress={rename} />
        </p>
      </form>
    {:else}
      <div class="links">
        <TextButton label={m.free_rename()} onpress={rename} />
        <Ask
          label={m.free_remove()}
          question={m.free_remove_question({ title: name })}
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
{/snippet}

<style>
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
