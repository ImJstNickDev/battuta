<script lang="ts">
  import { ApiError, makeDuel } from "../../api/client";
  import type { DuelRow } from "../../api/generated/DuelRow";
  import Field from "../../look/Field.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import type { Run } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { recordOf } from "./run";
  import { problem } from "./said";
  import Share from "./Share.svelte";

  interface Props {
    /** The text, and the ghost to beat. */
    run: Run;
    /** Names that somebody may want again. */
    known?: readonly string[];
    onsent?: (row: DuelRow) => void;
    /** It is the main thing of its page: the space bar sends it. */
    main?: boolean;
    /** What is written in the field. */
    name?: string;
  }

  let { run, known = [], onsent, main = false, name = $bindable("") }: Props = $props();

  const id = $props.id();
  // svelte-ignore non_reactive_update
  let form: HTMLFormElement;
  let wrong = $state("");
  let failed = $state("");
  let busy = $state(false);
  let sent = $state.raw<DuelRow>();

  async function send(to: string | null): Promise<void> {
    if (busy) return;
    [wrong, failed] = ["", ""];
    if (to && to.toLowerCase() === app.info?.me?.name.toLowerCase()) {
      wrong = m.rivals_own_name();
      return;
    }
    busy = true;
    try {
      const record = await recordOf(run);
      // Without its keys, which somebody can erase, a run has no ghost.
      if (record) sent = await makeDuel({ run: record, to });
      else failed = m.rivals_no_text();
      if (sent) onsent?.(sent);
    } catch (error) {
      if (to && error instanceof ApiError && error.code === "not_found") wrong = m.rivals_unknown_name();
      else failed = problem(error);
    }
    busy = false;
  }

  function onsubmit(event: SubmitEvent): void {
    event.preventDefault();
    void send(name.trim());
  }
</script>

<!-- A challenge at a distance, with a text that has just been typed: for one person, or a link. -->
<div class="send">
  {#if sent}
    {#if sent.to}
      <p role="status"><strong>{m.rivals_sent({ name: sent.to.name })}</strong> {m.rivals_sent_more()}</p>
    {:else}
      <p role="status">{m.rivals_sent_link()}</p>
      <Share path="/duel/{sent.code}" />
    {/if}
  {:else}
    <form {onsubmit} bind:this={form}>
      <Field
        label={m.rivals_send_name()}
        help={m.rivals_send_name_help()}
        error={wrong}
        bind:value={name}
        required
        maxlength={24}
        autocomplete="off"
        list={known.length > 0 ? `${id}-known` : undefined}
      />
      <datalist id="{id}-known">{#each known as one (one)}<option value={one}></option>{/each}</datalist>
      <div class="go">
        {#if main}<SpaceBar alone submit label={m.rivals_send_go()} {busy} />
        {:else}<TextButton label={m.rivals_send_go()} onpress={() => form.requestSubmit()} disabled={busy} />{/if}
        <TextButton label={m.rivals_send_link()} onpress={() => void send(null)} disabled={busy} />
      </div>
    </form>
    {#if failed}<p role="alert">{failed}</p>{/if}
  {/if}
</div>

<style>
  .send {
    display: grid;
    gap: 0.75rem;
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
    margin-top: 1rem;
  }
</style>
