<script lang="ts">
  import { untrack } from "svelte";
  import { hideSentence } from "../../api/client";
  import { ownName } from "../../app/names";
  import { inFigures } from "../../app/numbers";
  import { LANGUAGES, loadHideable, loadSources } from "../../learn/content";
  import Choice from "../../look/Choice.svelte";
  import Field from "../../look/Field.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { Asking } from "./asking.svelte";
  import { chaptersOf, find, type Line, linesOf } from "./book";
  import Frame from "./Frame.svelte";
  import Wrong from "./Wrong.svelte";

  /** How many sentences more, each time that the end comes near. */
  const PAGE = 60;
  const ALL = "";
  const HIDDEN = "hidden";
  /** In the order of the book. */
  const NAMES: Readonly<Record<string, () => string>> = {
    absurd: m.admin_sentences_kind_absurd,
    everyday: m.admin_sentences_kind_everyday,
    proverbs: m.admin_sentences_kind_proverbs,
    facts: m.admin_sentences_kind_facts,
    marks: m.admin_sentences_kind_marks,
    possessives: m.admin_sentences_kind_possessives,
    early: m.admin_sentences_kind_early,
    exam: m.admin_sentences_kind_exam,
    tongue: m.admin_sentences_kind_tongue,
    names: m.admin_sentences_kind_names,
    office: m.admin_sentences_kind_office,
    long: m.admin_sentences_kind_long,
  };
  /** A kind added later has its own name until somebody translates it. */
  const kindName = (kind: string) => NAMES[kind]?.() ?? kind;

  let language = $state(app.settings.language);
  let kind = $state(ALL);
  let search = $state("");
  let most = $state(PAGE);

  let lines = $state.raw<readonly Line[]>([]);
  let sources = $state.raw<ReadonlyMap<string, string>>(new Map());
  /** The one that has the focus when somebody comes here with Tab. */
  let at = $state("");
  let told = $state("");

  const reading = new Asking();
  const hiding = new Asking();

  const hidden = $derived(new Set(app.info?.hidden[language]));
  const kinds = $derived([...new Set(lines.map((line) => line.kind))]);

  async function read(): Promise<void> {
    const wanted = language;
    await reading.ask(async () => {
      const [texts, addresses] = await Promise.all([
        loadHideable(wanted),
        loadSources(wanted),
      ]);
      if (wanted !== language) return;
      lines = linesOf(texts, Object.keys(NAMES));
      sources = addresses;
    });
  }
  $effect(() => {
    void language;
    untrack(() => void read());
  });

  /**
   * What is on the page. A sentence that is brought back stays among the hidden ones until
   * somebody asks for something else: whoever pressed the wrong one can press it again.
   */
  const found = $derived.by(() => {
    const kept = lines.filter((line) =>
      kind === HIDDEN ? untrack(() => hidden).has(line.code) : kind === ALL || line.kind === kind,
    );
    return find(kept, search);
  });
  const chapters = $derived(chaptersOf(found, most));
  const first = $derived(found.some(({ code }) => code === at) ? at : found[0]?.code);

  $effect(() => {
    void found;
    most = PAGE;
  });

  /** Grows the page long before its end is in sight. */
  function end(mark: HTMLElement): () => void {
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) most += PAGE;
      },
      { rootMargin: "1500px" },
    );
    watch.observe(mark);
    return () => watch.disconnect();
  }

  function set(spoken: string, code: string, on: boolean): void {
    const { info } = app;
    if (!info) return;
    const others = (info.hidden[spoken] ?? []).filter((one) => one !== code);
    app.info = {
      ...info,
      hidden: { ...info.hidden, [spoken]: on ? [...others, code] : others },
    };
  }

  /** It shows at once, and goes back if the server refuses it. */
  async function turn({ code }: Line): Promise<void> {
    const on = !hidden.has(code);
    // Another one may be open when the answer comes.
    const spoken = language;
    set(spoken, code, on);
    told = on ? m.admin_sentence_is_hidden() : m.admin_sentence_is_shown();
    if (await hiding.ask(() => hideSentence({ language: spoken, code, hidden: on }))) return;
    set(spoken, code, !on);
    told = "";
  }

  function onkeydown(event: KeyboardEvent): void {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    const book = event.currentTarget as HTMLElement;
    if (!step || !(event.target instanceof HTMLButtonElement)) return;
    event.preventDefault();
    const all = [...book.querySelectorAll("button")];
    all[all.indexOf(event.target) + step]?.focus();
  }

  const siteOf = (address: string) => new URL(address).hostname.replace(/^www\./u, "");

  const title = $derived.by(() => {
    if (lines.length === 0) return m.admin_part_sentences();
    const count = lines.length;
    const sentences = inFigures(count);
    const hiddenCount = lines.filter(({ code }) => hidden.has(code)).length;
    if (hiddenCount === 0) return m.admin_sentences_title({ count, sentences });
    return m.admin_sentences_title_hidden({
      count,
      sentences,
      hiddenCount,
      hidden: inFigures(hiddenCount),
    });
  });
</script>

<Frame part="sentences" {title} lead={m.admin_sentences_lead()} {reading} onagain={read}>
  <div class="find">
    <div>
      <Field
        type="search"
        label={m.admin_sentences_search()}
        autocomplete="off"
        bind:value={search}
      />
      <Choice
        label={m.admin_sentences_language()}
        options={LANGUAGES.map(({ code }) => ({ value: code, label: ownName(code) }))}
        bind:value={language}
      />
    </div>
    <Choice
      label={m.admin_sentences_kind()}
      options={[
        { value: ALL, label: m.admin_sentences_all() },
        ...kinds.map((one) => ({ value: one, label: kindName(one) })),
        { value: HIDDEN, label: m.admin_sentences_hidden() },
      ]}
      bind:value={kind}
    />
  </div>

  <div class="said">
    <div aria-live="polite" aria-atomic="true">
      {#if lines.length > 0 && kind === HIDDEN && !search && found.length === 0}
        {m.admin_sentences_none_hidden()}
      {:else if search || kind !== ALL}
        {m.admin_sentences_found({ count: found.length, sentences: inFigures(found.length) })}
      {/if}
    </div>
    <div class="unseen" aria-live="polite" aria-atomic="true">{told}</div>
    <Wrong afloat text={hiding.wrong} />
  </div>

  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="book" {onkeydown}>
    {#each chapters as chapter (chapter.kind)}
      <section>
        <h2>{kindName(chapter.kind)}</h2>
        <ul role="list">
          {#each chapter.lines as line (line.code)}
            {@const off = hidden.has(line.code)}
            {@const source = sources.get(line.text)}
            <li class:off class:tall={line.text.includes("\n")}>
              <button
                type="button"
                lang={language}
                tabindex={line.code === first ? 0 : -1}
                onfocus={() => (at = line.code)}
                onclick={() => void turn(line)}
              >
                <span class="text">{line.text}</span>
                <span class="do">{off ? m.admin_sentence_show() : m.admin_sentence_hide()}</span>
              </button>
              {#if source}
                <a
                  href={source}
                  target="_blank"
                  rel="noreferrer"
                  tabindex={line.code === first ? 0 : -1}
                ><span class="unseen">{m.admin_sentence_source()}</span> {siteOf(source)}</a>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/each}
    {#if found.length > most}{#key most}<div {@attach end}></div>{/key}{/if}
  </div>
</Frame>

<style>
  .find {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 30rem), 1fr));
    gap: 1.5rem 3rem;
    align-items: start;

    --widest: 11rem;
  }

  /* Two columns on a phone too: the book has to begin soon. */
  @media (max-width: 640px) {
    .find {
      --widest: 8.5rem;
    }
  }

  .find > div {
    display: grid;
    gap: 1.5rem;
  }

  .said [aria-live]:first-child {
    font-size: 1.5rem;
  }

  .book {
    display: grid;
    gap: 2.5rem;
    max-width: 70rem;
  }

  h2 {
    font-size: max(1.75rem, calc(34 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }

  ul {
    margin-top: 0.75rem;
  }

  li {
    /* Room for what leans out: what is far away is not drawn. */
    --room: 2rem;

    position: relative;
    z-index: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.5rem;
    align-items: baseline;
    margin: 0 calc(-1 * var(--room));
    padding: 0 var(--room);
    contain-intrinsic-size: auto 2.75rem;
    content-visibility: auto;
  }

  li button {
    display: flex;
    flex: 1 1 14rem;
    gap: 1rem;
    align-items: baseline;
    justify-content: space-between;
    min-width: 0;
    padding: 0.375rem 0;
    font-size: 1.5rem;
    line-height: 1.3;
  }

  li a {
    width: 12rem;
    padding: 0.375rem 0;
    font-size: 1.0625rem;
    overflow-wrap: anywhere;
  }

  /* A letter and a story have lines of their own. */
  .text {
    white-space: pre-line;
  }

  .do {
    font-size: 1.125rem;
    font-weight: 700;
    white-space: nowrap;
    text-decoration: underline 2px;
    text-underline-offset: 0.2em;
  }

  /* The page is for reading: the word comes when somebody is on a line. */
  li:not(.off) .do {
    opacity: 0;
  }

  li:is(:hover, :focus-within) .do {
    opacity: 1;
  }

  /* A finger is never on a line without pressing it: the sentence takes the room. */
  @media (hover: none), (max-width: 640px) {
    li:not(.off) .do {
      position: absolute;
      opacity: 0;
    }

    li a {
      width: 100%;
      padding-top: 0;
    }
  }

  .off .text {
    text-decoration: line-through 2px;
  }

  .off::before {
    position: absolute;
    z-index: -1;
    inset: 2px 0.5rem 2px calc(var(--room) - 0.75rem);
    background: var(--later);
    content: "";
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  /* So many lines would lean out of the page. */
  .tall::before {
    transform: none;
  }
</style>
