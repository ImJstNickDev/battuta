<script lang="ts">
  import { tick } from "svelte";
  import { getAudit } from "../../api/client";
  import type { AuditRow } from "../../api/generated/AuditRow";
  import { LANGUAGES, loadSentences, sentenceKinds } from "../../learn/content";
  import { codeOf } from "../../learn/sentences";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { ownName } from "../account/languages";
  import { Asking } from "./asking.svelte";
  import Frame from "./Frame.svelte";
  import { said, sentenceIn } from "./log";
  import Part from "./Part.svelte";
  import { capital, dayOf, timeOf } from "./say";
  import Wrong from "./Wrong.svelte";

  /** How many rows the server gives at a time. */
  const PAGE = 50;
  const now = new Date();
  const reading = new Asking();
  let rows = $state.raw<readonly AuditRow[]>([]);
  /** There is nothing before the last row. */
  let over = $state(false);
  let list: HTMLElement;
  /** The sentences that the log speaks of, by their code. */
  let sentences = $state.raw<ReadonlyMap<string, string>>(new Map());

  const read = () =>
    reading.ask(async () => {
      const more = await getAudit(rows.at(-1)?.id);
      over = more.length < PAGE;
      await learn(more);
      rows = [...rows, ...more];
    });
  void read();

  /** The word to press goes further down: the focus goes to what it has brought. */
  async function goOn(): Promise<void> {
    const count = rows.length;
    if (!(await read())) return;
    await tick();
    list.querySelectorAll("li")[count]?.focus();
  }

  async function learn(more: readonly AuditRow[]): Promise<void> {
    const wanted = new Set(more.flatMap((row) => sentenceIn(row) ?? []));
    const next = new Map(sentences);
    for (const { code: language } of LANGUAGES) {
      if (!wanted.has(language)) continue;
      for (const { text } of await loadSentences(language, sentenceKinds(language)))
        if (wanted.has(codeOf(text))) next.set(codeOf(text), text);
    }
    sentences = next;
  }

  function subjectOf(row: AuditRow): string {
    const sentence = sentenceIn(row);
    if (sentence) {
      // One that a later release has taken away has only its code left.
      const text = sentences.get(sentence[1]);
      return text ? m.admin_log_quoted({ text }) : sentence[1];
    }
    return row.action === "language" ? ownName(row.subject) : row.subject;
  }

  const days = $derived.by(() => {
    const all = Map.groupBy(rows, ({ at }) => dayOf(at, now));
    return [...all];
  });
</script>

<Frame part="log" title={m.admin_log_title()} lead={m.admin_log_lead()}>
  <div class="days" bind:this={list}>
  {#each days as [day, actions] (day)}
    <Part title={capital(day)}>
      <ul role="list" aria-label={m.admin_log_list({ day })}>
        {#each actions as row (row.id)}
          <li tabindex="-1"><time datetime={new Date(row.at).toISOString()}>{timeOf(row.at)}</time> <span>{said(row, subjectOf(row))}</span></li>
        {/each}
      </ul>
    </Part>
  {/each}
  </div>
  {#if reading.wrong}<Wrong text={reading.wrong} onagain={read} />
  {:else if rows.length > 0 && !over}
    <p><TextButton label={m.admin_log_more()} disabled={reading.busy} onpress={goOn} /></p>
  {/if}
</Frame>

<style>
  .days {
    display: grid;
    gap: 2.5rem;
  }

  /* The hours are as wide as they are written: "03:35", "11:35 PM". */
  ul {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 0.5rem 1.5rem;
    max-width: 56rem;
  }

  li {
    display: grid;
    grid-template-columns: subgrid;
    grid-column: 1 / -1;
    overflow-wrap: anywhere;
  }

  time {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
</style>
