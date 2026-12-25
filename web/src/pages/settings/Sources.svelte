<script lang="ts">
  import Page from "../../app/Page.svelte";
  import Rows from "../../look/Rows.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { type Kind, licencesOf, SOURCES } from "./sources";

  /** Whoever uses an AGPL program over a network can ask for its code. */
  const code = SOURCES.find(({ kind }) => kind === "ours")?.sources[0]?.url;

  const NAMES: Readonly<Record<Kind, () => string>> = {
    words: m.settings_sources_words,
    books: m.settings_sources_books,
    code: m.settings_sources_code,
    keyboards: m.settings_sources_keyboards,
    typefaces: m.settings_sources_typefaces,
    ours: m.settings_sources_ours,
  };
  /** A book has a title in its own language, everything else has an English one. */
  const languageOf = (id: string) => /\/books\/(\w+)\//u.exec(id)?.[1] ?? "en";
</script>

<Page ground="lilac" here="settings" title={m.settings_sources()}>
  {#each SOURCES as { kind, sources } (kind)}
    <section aria-labelledby={kind}>
      <h2 id={kind}>{NAMES[kind]()}</h2>
      <Rows label={NAMES[kind]()} items={sources} key={({ id }) => id}>
        {#snippet row({ id, title, author, url, licence, changes })}
          <b lang={languageOf(id)}>{#if url}<a href={url}>{title}</a>{:else}{title}{/if}</b>
          <p lang="en">{author}</p>
          {#if licence === "public domain"}<p>{m.settings_sources_free()}</p>
          {:else}
            <p>
              {m.settings_sources_licence()}:
              {#each licencesOf(licence) as one, index (one.name)}{index > 0 ? ", " : ""}<a href={one.url}>{one.name}</a>{/each}
            </p>
          {/if}
          {#if changes}
            <details>
              <summary>{m.settings_sources_changes()}</summary>
              <p lang="en">{changes}</p>
            </details>
          {/if}
        {/snippet}
      </Rows>
    </section>
  {/each}
  <section>
    <h2>{m.settings_sources_app()}</h2>
    <p>
      {m.settings_sources_app_more()}
      {#if app.info}{m.settings_sources_version({ version: app.info.version })}{/if}
    </p>
    <p><a href={code}>{m.settings_sources_app_link()}</a></p>
    <p>
      {m.settings_sources_licence()}:
      <a href="https://spdx.org/licenses/AGPL-3.0-only.html">AGPL 3.0</a>
    </p>
  </section>
</Page>

<style>
  /* The shortest names have three letters. */
  p a {
    display: inline-block;
    min-width: var(--finger);
  }

  /* Two beside each other, where there is room. */
  section > :global(ul) {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 34rem), 1fr));
    gap: 0 4rem;
    align-items: start;
    max-width: none;
  }

  h2 {
    font-size: max(1.75rem, calc(36 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.05;
  }

  summary {
    width: fit-content;
    cursor: pointer;
  }

  details p {
    margin-top: 0.375rem;
  }
</style>
