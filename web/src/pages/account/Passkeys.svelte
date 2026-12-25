<script lang="ts">
  import { onMount, tick } from "svelte";
  import {
    answerNewPasskey,
    ApiError,
    askNewPasskey,
    getPasskeys,
    removePasskey,
  } from "../../api/client";
  import type { PasskeyRow } from "../../api/generated/PasskeyRow";
  import Ask from "../../look/Ask.svelte";
  import Field from "../../look/Field.svelte";
  import Rows from "../../look/Rows.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { Attempt } from "./attempt.svelte";
  import { daysAgo } from "./days";
  import Part from "./Part.svelte";
  import { create, hasPasskeys } from "./passkeys";

  const { name }: { name: string } = $props();

  let rows = $state.raw<readonly PasskeyRow[]>([]);
  let open = $state(false);
  let done = $state(false);
  let password = $state("");
  let called = $state("");
  // svelte-ignore non_reactive_update
  let form: HTMLFormElement;
  let place: HTMLElement;

  const list = new Attempt({ offline: m.account_list_failed });
  const making = new Attempt({
    wrong_credentials: m.account_yours_wrong,
    not_found: m.account_keys_never,
    full: m.account_keys_full,
    already: m.account_keys_already,
    cancelled: m.account_keys_cancelled,
  });
  const removing = new Attempt();

  const look = () => list.run(async () => (rows = await getPasskeys()));
  onMount(() => void look());

  async function turn(to: boolean): Promise<void> {
    open = to;
    if (to) done = false;
    [password, called] = ["", ""];
    making.forget();
    await tick();
    if (to) form.querySelector<HTMLElement>("input:not(.unseen)")?.focus();
    else place.querySelector<HTMLElement>(".add button")?.focus();
  }

  async function onsubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const made = await making.run(async () => {
      const question = await askNewPasskey({ password });
      const credential = await create(question);
      rows = [...rows, await answerNewPasskey(question.id, { name: called || null, credential })];
    });
    if (!made) return;
    done = true;
    await turn(false);
  }

  const remove = ({ id }: PasskeyRow) =>
    removing.run(async () => {
      await removePasskey(id).catch((error: unknown) => {
        // Gone already, from another browser: it is what was asked for.
        if (!(error instanceof ApiError) || error.code !== "not_found") throw error;
      });
      rows = rows.filter((row) => row.id !== id);
    });

  function told({ created_at, used_at }: PasskeyRow): string {
    const now = Date.now();
    const made = daysAgo(created_at, now);
    if (used_at === null) return m.account_keys_unused({ made });
    return m.account_keys_used({ made, used: daysAgo(used_at, now) });
  }
</script>

<div bind:this={place}>
  <Part title={m.account_keys()} help={hasPasskeys() ? m.account_keys_more() : m.account_keys_never()}>
    <Rows label={m.account_keys()} items={rows} key={({ id }) => id}>
      {#snippet row(passkey)}<b>{passkey.name}</b> {told(passkey)}{/snippet}
      {#snippet action(passkey)}
        <Ask
          label={m.account_remove()}
          about={passkey.name}
          question={m.account_remove_ask({ name: passkey.name })}
          more={m.account_remove_more()}
          yes={m.account_remove_yes()}
          onyes={() => remove(passkey)}
        />
      {/snippet}
    </Rows>
    <p role="alert">{list.shown || removing.shown}</p>
    {#if list.code}
      <TextButton label={m.app_retry()} onpress={() => void look()} />
    {:else if open}
      <form bind:this={form} {onsubmit}>
        <input class="unseen" name="username" autocomplete="username" value={name} readonly tabindex="-1" aria-hidden="true" />
        <Field
          label={m.account_keys_called()}
          name="passkey-name"
          autocomplete="off"
          maxlength={40}
          help={m.account_keys_called_help()}
          bind:value={called}
        />
        <Field
          label={m.account_yours()}
          type="password"
          name="password"
          autocomplete="current-password"
          required
          help={m.account_keys_password_help()}
          error={making.code === "wrong_credentials" ? making.said : undefined}
          bind:value={password}
        />
        {#if making.code && making.code !== "wrong_credentials"}<p role="alert">{making.shown}</p>{/if}
        <SpaceBar submit alone label={m.account_keys_go()} busy={making.held} />
        <TextButton label={m.app_leave()} onpress={() => void turn(false)} />
      </form>
    {:else if hasPasskeys()}
      <div class="add"><TextButton label={m.account_keys_add()} onpress={() => void turn(true)} /></div>
    {/if}
    <p role="status">{done ? m.account_keys_done() : ""}</p>
  </Part>
</div>
