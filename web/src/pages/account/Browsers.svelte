<script lang="ts">
  import { onMount, tick } from "svelte";
  import { ApiError, endSession, getSessions } from "../../api/client";
  import type { SessionRow } from "../../api/generated/SessionRow";
  import { toTitle } from "../../look/focus";
  import Rows from "../../look/Rows.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { Attempt } from "./attempt.svelte";
  import { daysAgo } from "./days";
  import Part from "./Part.svelte";
  import Trouble from "./Trouble.svelte";

  let rows = $state.raw<readonly SessionRow[]>([]);
  const list = new Attempt();
  const closing = new Attempt();

  const look = () =>
    list.run(async () => {
      // The one in use first: the others are compared with it.
      rows = (await getSessions()).toSorted((a, b) => Number(b.current) - Number(a.current));
    });
  onMount(() => void look());

  /** More than these hide what comes after them on the page. */
  const FEW = 5;
  let all = $state(false);
  const seen = $derived(all || rows.length <= FEW + 1 ? rows : rows.slice(0, FEW));

  let line = $state<HTMLElement>();
  /** The word that was pressed goes away: the first of the new rows has the focus. */
  async function more(): Promise<void> {
    all = true;
    await tick();
    line?.parentElement?.querySelectorAll<HTMLElement>("li button")[FEW - 1]?.focus();
  }

  const others = $derived(rows.filter(({ current }) => !current));

  /** Nothing is lost: whoever has the password comes in again. So there is no question before. */
  async function close(some: readonly SessionRow[]): Promise<void> {
    await closing.run(async () => {
      for (const { id } of some) {
        await endSession(id).catch((error: unknown) => {
          // Gone already.
          if (!(error instanceof ApiError) || error.code !== "not_found") throw error;
        });
        rows = rows.filter((row) => row.id !== id);
      }
    });
    if (document.activeElement === document.body) toTitle();
  }
</script>

<Part title={m.account_browsers()}>
  <Rows label={m.account_browsers()} items={seen} key={({ id }) => id}>
    {#snippet row({ device, seen_at, current })}
      <b>{device || m.account_browser_unknown()}</b>
      {current
        ? m.account_browser_here()
        : m.account_browser_seen({ when: daysAgo(seen_at, Date.now()) })}
    {/snippet}
    {#snippet action(session)}
      {#if !session.current}
        <TextButton
          label={m.account_browser_close()}
          about={session.device || m.account_browser_unknown()}
          onpress={() => void close([session])}
        />
      {/if}
    {/snippet}
  </Rows>
  <Trouble attempt={list.code ? list : closing} />
  {#if list.code}<TextButton label={m.app_retry()} onpress={() => void look()} />{/if}
  {#if others.length > 1}
    <p class="all" bind:this={line}>
      {#if seen !== rows}
        <TextButton
          label={m.account_browsers_more({ count: rows.length - seen.length })}
          onpress={() => void more()}
        />
      {/if}
      <TextButton label={m.account_browsers_close()} onpress={() => void close(others)} />
    </p>
  {/if}
</Part>

<style>
  .all {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.75rem;
  }
</style>
