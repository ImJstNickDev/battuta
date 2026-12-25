<script lang="ts">
  import { changePlatform, getInfo, getPlatform } from "../../api/client";
  import type { Platform } from "../../api/generated/Platform";
  import Choice from "../../look/Choice.svelte";
  import Field from "../../look/Field.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import Toggle from "../../look/Toggle.svelte";
  import { m } from "../../paraglide/messages";
  import { locales } from "../../paraglide/runtime";
  import { app } from "../../state/app.svelte";
  import { nameOf } from "../settings/names";
  import { Asking } from "./asking.svelte";
  import Frame from "./Frame.svelte";
  import Wrong from "./Wrong.svelte";

  const reading = new Asking();
  const saving = new Asking();
  let platform = $state.raw<Platform>();
  let contact = $state("");
  let saved = $state(false);

  const read = () =>
    reading.ask(async () => {
      platform = await getPlatform();
      ({ contact } = platform);
    });
  void read();

  /** The answer shows at once, and goes back if the server refuses it. */
  async function change(wanted: Partial<Platform>): Promise<boolean> {
    const before = platform;
    if (!before) return false;
    const next = { ...before, ...wanted };
    platform = next;
    const done = await saving.ask(async () => {
      platform = await changePlatform(next);
      app.info = await getInfo();
    });
    if (!done) platform = before;
    return done;
  }

  async function save(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    saved = false;
    saved = await change({ contact });
    // The button that was pressed is gone.
    if (saved) form.querySelector("textarea")?.focus();
  }

  const lengths = $derived(
    [...new Set([8, 12, 15, 20, ...(platform ? [platform.password] : [])])]
      .toSorted((one, other) => one - other)
      .map((count) => ({ value: count, label: m.admin_password_size({ count }) })),
  );
</script>

<Frame
  part="installation"
  title={m.admin_installation_title()}
  lead={m.admin_installation_lead()}
  {reading}
  onagain={read}
>
  {#if saving.wrong}<Wrong afloat text={saving.wrong} />{/if}
  {#if platform}
    <Toggle
      label={m.admin_guests()}
      help={m.admin_guests_help()}
      value={platform.guests}
      onchoose={(guests) => void change({ guests })}
    />
    <Toggle
      label={m.admin_boards()}
      help={m.admin_boards_help()}
      value={platform.boards}
      onchoose={(boards) => void change({ boards })}
    />
    <Choice
      label={m.admin_language()}
      help={m.admin_language_help()}
      options={locales.map((locale) => ({ value: locale as string, label: nameOf(locale) }))}
      value={platform.language}
      onchoose={(language) => void change({ language })}
    />
    <Choice
      label={m.admin_password()}
      help={m.admin_password_help()}
      options={lengths}
      value={platform.password}
      onchoose={(password) => void change({ password })}
    />
    <form onsubmit={save}>
      <Field
        label={m.admin_contact()}
        help={m.admin_contact_help()}
        maxlength={300}
        lines={2}
        bind:value={contact}
      />
      {#if contact.trim() !== platform.contact}
        <SpaceBar submit alone label={m.admin_contact_save()} busy={saving.busy} />
      {/if}
      <p role="status">{saved && contact.trim() === platform.contact ? m.admin_contact_saved() : ""}</p>
    </form>
  {/if}
  <p>{m.admin_version({ version: app.info?.version ?? "", address: location.origin })}</p>
</Frame>

<style>
  form {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 1rem;
  }
</style>
