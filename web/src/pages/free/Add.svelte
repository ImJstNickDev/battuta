<script lang="ts">
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import { firstOf, isEmpty, type OwnText, readFile, readPlain, TextError, type Trouble } from "../../learn/own";
  import Field from "../../look/Field.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";

  let title = $state("");
  let text = $state("");
  /** What was wrong with the file, or with what was written. */
  let [fileTrouble, trouble] = $state<[Trouble | undefined, Trouble | undefined]>([undefined, undefined]);
  let busy = $state(false);
  let over = $state(false);

  const TROUBLES: Record<Trouble, () => string> = {
    large: m.free_trouble_large,
    protected: m.free_trouble_protected,
    broken: m.free_trouble_broken,
    unknown: m.free_trouble_unknown,
    empty: m.free_trouble_empty,
    full: m.free_trouble_full,
  };

  /** Keeps a text and opens its page. Says what is wrong with it, if it cannot. */
  async function keep(own: () => Promise<OwnText> | OwnText): Promise<Trouble | undefined> {
    busy = true;
    try {
      go(`/free/text/${await app.addText(await own())}`, true);
    } catch (error) {
      if (!(error instanceof TextError)) throw error;
      return error.trouble;
    } finally {
      busy = false;
    }
    return undefined;
  }

  async function open(files: FileList | null | undefined): Promise<void> {
    const file = files?.[0];
    if (file && !busy) [fileTrouble, trouble] = [await keep(() => readFile(file)), undefined];
  }

  async function paste(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (busy) return;
    if (isEmpty(text)) trouble = "empty";
    else {
      const own = readPlain(text);
      trouble = await keep(() => ({ ...own, title: title.trim() || own.title || firstOf(text) }));
    }
    fileTrouble = undefined;
  }

  function ondrop(event: DragEvent): void {
    event.preventDefault();
    over = false;
    void open(event.dataTransfer?.files);
  }
</script>

<svelte:window
  {ondrop}
  ondragover={(event) => {
    event.preventDefault();
    over = true;
  }}
  ondragleave={(event) => (over = event.relatedTarget !== null)}
/>

<Page ground="mint" here="free" title={m.free_add_title()} lead={app.info?.me ? m.free_add_lead() : m.free_add_lead_guest()}>
  {#if app.texts.length > 0}
    <section>
      <h2>{m.free_texts()}</h2>
      <ul role="list">
        {#each app.texts as { id, title: name } (id)}
          <li><a href="/free/text/{id}"><span><Upright text={name} /></span></a></li>
        {/each}
      </ul>
    </section>
  {/if}
  <div class="file">
    <label class:over class:busy>
      <input
        type="file"
        accept=".epub,.txt,.md,text/plain,application/epub+zip"
        aria-describedby="file-trouble"
        disabled={busy}
        onchange={({ currentTarget }) => {
          void open(currentTarget.files);
          currentTarget.value = "";
        }}
      />
      <span><Upright text={busy ? m.free_file_busy() : m.free_file()} /></span>
    </label>
    <div id="file-trouble" aria-live="assertive" aria-atomic="true">{fileTrouble ? TROUBLES[fileTrouble]() : ""}</div>
  </div>
  <form onsubmit={paste}>
    <Field label={m.free_paste()} lines={6} bind:value={text} error={trouble && TROUBLES[trouble]()} />
    {#if text}
      <Field label={m.free_paste_title()} help={m.free_paste_title_help()} maxlength={120} bind:value={title} />
    {/if}
    <SpaceBar submit alone {busy} label={m.free_add_this()} />
  </form>
</Page>

<style>
  h2 {
    font-size: 1.5rem;
    font-weight: 800;
    letter-spacing: -0.01em;
    line-height: 1.2;
  }

  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr));
    gap: 1rem 4px;
    margin: 1rem 0 0 1.25rem;
  }

  li {
    display: grid;
  }

  a {
    display: grid;
    align-content: center;
    min-height: 3.75rem;
    padding: 0.375rem 1.25rem;
    background: var(--later);
    font-weight: 700;
    line-height: 1.2;
    text-decoration: none;
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  a:hover {
    background: color-mix(in oklab, var(--later), var(--ink) 14%);
  }

  /* A title can be as long as a sentence. */
  a span {
    display: -webkit-box;
    /* A word that stands up leans out of its line, and would be cut. */
    margin: 0 -0.5em;
    padding: 0 0.5em;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow-wrap: anywhere;
  }

  form {
    display: grid;
    gap: 1.5rem;
    justify-items: start;
  }

  form > :global(.field) {
    width: 100%;
  }

  /* The text is what the page is about. */
  form > :global(.tall) {
    max-width: none;
  }

  .file {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 2rem;
    align-items: center;
  }

  label {
    position: relative;
    display: grid;
    place-content: center;
    min-height: 4rem;
    margin-left: 1.625rem;
    padding: 0.5rem 2rem;
    background: var(--later);
    font-size: max(1.25rem, calc(26 * var(--d)));
    font-weight: 700;
    cursor: pointer;
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  label:hover {
    background: color-mix(in oklab, var(--later), var(--ink) 14%);
  }

  /* A file is over the page: let it go anywhere. */
  .over,
  .busy {
    background: var(--done);
    color: var(--on-done);
  }

  label:has(:focus-visible) {
    outline: 4px solid var(--ink);
    outline-offset: 4px;
  }

  input {
    position: absolute;
    inset: 0;
    width: 100%;
    opacity: 0;
    cursor: inherit;
  }

  [aria-live] {
    flex: 1 1 18rem;
    max-width: 38rem;
    font-weight: 700;
  }
</style>
