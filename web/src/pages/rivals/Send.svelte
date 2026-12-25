<script lang="ts">
  import { ApiError, makeDuel } from "../../api/client";
  import type { DuelRow } from "../../api/generated/DuelRow";
  import Field from "../../look/Field.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { type Run, speedOf } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { recordOf } from "./run";
  import { problem, told } from "./said";
  import Share from "./Share.svelte";

  interface Props {
    /** The text, and the ghost to beat. */
    run: Run;
    /** Names that somebody may want again. */
    known: readonly string[];
    onsent: () => void;
    /** Who is wanted, if that is known. */
    to: string;
    /** Where another text is typed. */
    test: string;
  }

  const { run, known, onsent, to: wanted, test }: Props = $props();

  const id = $props.id();
  /** Enough to know the text again. */
  const start = $derived(run.lines.join(" ").split(" ").slice(0, 4).join(" "));
  // svelte-ignore state_referenced_locally
  let name = $state(wanted);
  let wrong = $state("");
  let failed = $state("");
  let busy = $state(false);
  let sent = $state.raw<DuelRow>();

  async function send(to: string | null): Promise<void> {
    if (busy) return;
    [wrong, failed, sent] = ["", "", undefined];
    if (to && to.toLowerCase() === app.info?.me?.name.toLowerCase()) {
      wrong = m.rivals_own_name();
      return;
    }
    busy = true;
    try {
      const record = await recordOf(run);
      // Without its keys, which somebody can erase, a run has no ghost.
      if (record) {
        sent = await makeDuel({ run: record, to });
        name = "";
        onsent();
      } else failed = m.rivals_no_text();
    } catch (error) {
      if (to && error instanceof ApiError && error.code === "not_found") wrong = m.rivals_unknown_name();
      else failed = problem(error);
    } finally {
      busy = false;
    }
  }

  function onsubmit(event: SubmitEvent): void {
    event.preventDefault();
    void send(name.trim());
  }
</script>

<!-- A challenge at a distance, with a text that has just been typed: for one person, or a link. -->
<div class="send">
  <p>
    {m.rivals_duels_text({ start, speed: told(speedOf(run.score)) })}
    <TextButton label={m.rivals_duels_other()} href={test} />
  </p>
  <form {onsubmit}>
    <Field
      label={m.rivals_send_name()}
      error={wrong}
      bind:value={name}
      required
      maxlength={24}
      autocomplete="off"
      list={known.length > 0 ? `${id}-known` : undefined}
    />
    <datalist id="{id}-known">{#each known as one (one)}<option value={one}></option>{/each}</datalist>
    <div class="go">
      <SpaceBar alone submit label={m.rivals_send_go()} {busy} />
      <TextButton label={m.rivals_send_link()} onpress={() => void send(null)} disabled={busy} />
      <div aria-live="polite" aria-atomic="true">
        {#if sent}{sent.to ? m.rivals_sent({ name: sent.to.name }) : m.rivals_sent_link()}{/if}
      </div>
    </div>
    {#if sent && !sent.to}<Share path="/duel/{sent.code}" />{/if}
    <div aria-live="assertive" aria-atomic="true">{failed}</div>
  </form>
</div>

<style>
  .send {
    display: grid;
    gap: 1rem;
    justify-items: start;
  }

  form {
    width: 100%;
  }

  .go {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem 2rem;
    align-items: center;
    margin: 1rem 0;
  }

  [aria-live] {
    font-weight: 700;
  }
</style>
