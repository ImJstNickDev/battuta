<script lang="ts">
  import { getDuels } from "../../api/client";
  import type { DuelRow } from "../../api/generated/DuelRow";
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import Rows from "../../look/Rows.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { accuracyOf, speedOf } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { seenBy } from "./duels";
  import Gate from "./Gate.svelte";
  import { dateOf, myself, told } from "./said";
  import Send from "./Send.svelte";
  import Share from "./Share.svelte";
  import Track, { type Lane } from "./Track.svelte";

  let rows = $state.raw<readonly DuelRow[]>();
  let away = $state(false);

  async function read(): Promise<void> {
    away = false;
    try {
      rows = await getDuels();
    } catch {
      away = true;
    }
  }

  $effect(() => {
    if (app.info?.me) void read();
  });

  const all = $derived((rows ?? []).map((row) => Object.assign(seenBy(row), { row })));
  const waiting = $derived(all.filter(({ state }) => state === "answer"));
  const open = $derived([...waiting.slice(1), ...all.filter(({ state }) => state === "wait")]);
  const closed = $derived(all.filter(({ state }) => state !== "answer" && state !== "wait"));
  const known = $derived([...new Set(all.flatMap(({ other }) => (other ? [other.name] : [])))]);

  /** The last text that somebody else can type too. */
  const last = $derived(app.runs.findLast(({ place }) => /^(?:test|text|hard):/u.test(place)));

  /** Whoever has to answer does it first: a new challenge can wait. */
  let sending = $state(false);
  const answering = $derived(waiting.length > 0 && !sending);
  let to = $state("");

  const nobody = { ball: "plain", colours: "plain", title: "", plate: "plain" };
  /** You at the end of the lane, and the other still to start. Or the other way round. */
  const lanes = $derived.by((): Lane[] => {
    const other = waiting[0]?.other;
    const me = { id: 0, person: myself(), me: true };
    if (answering && other) return [{ id: 1, person: other, me: false, at: 1 }, { ...me, at: 0 }];
    return [{ ...me, at: 1 }, { id: 1, person: { ...nobody, name: to.trim() || m.rivals_nobody() }, me: false, at: 0 }];
  });
  /** Where each was when the first one came to the end. */
  const picture = ({ mine, theirs, other }: One): Lane[] => {
    const most = Math.max(mine, theirs, 1);
    return [
      { id: 0, person: myself(), me: true, at: mine / most },
      { id: 1, person: other ?? { ...nobody, name: "" }, me: false, at: theirs / most },
    ];
  };

  const title = $derived.by(() => {
    const name = waiting[0]?.other?.name ?? "";
    if (name) return m.rivals_duels_waiting({ count: waiting.length, name });
    return all.length > 0 ? m.rivals_duels_calm() : m.rivals_duels_empty();
  });

  type One = (typeof all)[number];
  const nameOf = ({ state, other, row }: One) => {
    const name = other?.name ?? "";
    if (state === "answer") return m.rivals_row_answer({ name });
    if (state === "wait") return row.to ? m.rivals_row_wait({ name }) : m.rivals_row_link();
    if (state === "won") return m.rivals_row_won({ name });
    return state === "lost" ? m.rivals_row_lost({ name }) : m.rivals_row_even({ name });
  };
  const moreOf = ({ state, row, mine, theirs }: One) => {
    const day = dateOf(row.at);
    if (state === "answer") return m.rivals_row_answer_more({ day });
    if (state === "wait") return m.rivals_row_wait_more({ day });
    return m.rivals_row_speeds({ mine: told(mine), theirs: told(theirs), day });
  };
</script>

{#snippet row(one: One)}<span>{nameOf(one)}</span><span>{moreOf(one)}</span>{/snippet}

<Gate {away} onretry={read}>
  {#if rows}
    <Page ground="pink" here="rivals" {title} name={m.rivals_duels()} lead={m.rivals_duels_lead()}>
      <Track {lanes} size="large" label={m.rivals_duels()} />
      {#if answering}
        <div class="words">
          <SpaceBar alone label={m.rivals_duels_go()} onpress={() => go(`/duel/${waiting[0]?.row.code}`)} />
          <TextButton label={m.rivals_duels_send()} onpress={() => (sending = true)} />
        </div>
      {:else}
        <section>
          <h2>{m.rivals_duels_send()}</h2>
          {#if last}
            <p>{m.rivals_duels_which({ speed: told(speedOf(last.score)), accuracy: accuracyOf(last.score) })}</p>
            <div class="send"><Send run={last} {known} main bind:name={to} onsent={() => void read()} /></div>
          {:else}
            <p>{m.rivals_duels_no_text()}</p>
            <TextButton label={m.rivals_duels_to_free()} href="/free" />
          {/if}
        </section>
      {/if}
      {#if open.length > 0}
        <section>
          <h2>{m.rivals_duels_open()}</h2>
          <Rows label={m.rivals_duels_open()} items={open} key={({ row: { code } }) => code} {row}>
            {#snippet action({ row: { code, to }, state })}
              {#if state === "answer"}<TextButton label={m.rivals_answer()} href="/duel/{code}" />
              {:else if !to}<Share bare path="/duel/{code}" />{/if}
            {/snippet}
          </Rows>
        </section>
      {/if}
      {#if closed.length > 0}
        <section>
          <h2>{m.rivals_duels_closed()}</h2>
          <Rows label={m.rivals_duels_closed()} items={closed} key={({ row: { code } }) => code} {row}>
            {#snippet action(one)}
              <div class="picture"><Track lanes={picture(one)} size="small" label="" /></div>
            {/snippet}
          </Rows>
        </section>
      {/if}
    </Page>
  {/if}
</Gate>

<style>
  .send {
    margin-top: 1rem;
  }

  .words {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem 2rem;
    align-items: center;
  }

  .picture {
    width: min(24rem, 100%);
  }

  h2 {
    margin-bottom: 0.5rem;
    font-size: max(1.75rem, calc(40 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.05;
  }
</style>
