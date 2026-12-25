<script lang="ts">
  import { backupAddress, getBackups, makeBackup } from "../../api/client";
  import type { BackupKind } from "../../api/generated/BackupKind";
  import type { BackupRow } from "../../api/generated/BackupRow";
  import type { Backups } from "../../api/generated/Backups";
  import Rows from "../../look/Rows.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { Asking } from "./asking.svelte";
  import Frame from "./Frame.svelte";
  import Part from "./Part.svelte";
  import { capital, dayOf, momentOf, sizeOf, timeOf } from "./say";
  import Wrong from "./Wrong.svelte";

  const KINDS: Readonly<Record<BackupKind, () => string>> = {
    night: m.admin_backup_night,
    hand: m.admin_backup_hand,
    upgrade: m.admin_backup_upgrade,
    restore: m.admin_backup_restore,
  };

  const owner = $derived(app.info?.me?.role === "owner");
  let now = $state.raw(new Date());

  const reading = new Asking();
  const making = new Asking();
  let backups = $state.raw<Backups>();
  let made = $state(false);

  const last = $derived(backups?.rows[0]);

  const read = () =>
    reading.ask(async () => {
      backups = await getBackups();
      now = new Date();
    });
  void read();

  async function make(): Promise<void> {
    made = false;
    made = await making.ask(makeBackup);
    // A failure too is news.
    await read();
  }

  const moment = (at: number) => ({ day: dayOf(at, now), time: timeOf(at) });

  const title = $derived.by(() => {
    if (!backups) return m.admin_part_backups();
    if (backups.failed_at !== null) return m.admin_backups_title_failed();
    return last
      ? m.admin_backups_title(moment(last.at))
      : m.admin_backups_title_none();
  });
  const lead = $derived(
    backups && backups.failed_at !== null
      ? m.admin_backups_failed(moment(backups.failed_at))
      : m.admin_backups_lead(),
  );
</script>

{#snippet row({ at, kind, size, name }: BackupRow)}
  <b>{capital(momentOf(at, now))}</b>
  {KINDS[kind]()}, {sizeOf(size)}. <span class="name">{name}</span>
{/snippet}

{#snippet action({ name, at }: BackupRow)}
  {#if owner}
    <TextButton label={m.admin_backup_download()} about={momentOf(at, now)} href={backupAddress(name)} />
  {/if}
{/snippet}

<Frame part="backups" {title} {lead} {reading} onagain={read}>
  {#if backups}
    <div class="make">
      <SpaceBar
        alone
        label={making.busy ? m.admin_backup_making() : m.admin_backup_make()}
        busy={making.busy}
        onpress={make}
      />
      <p role="status">{made ? m.admin_backup_made() : ""}</p>
      {#if making.wrong}<Wrong text={making.wrong} />{/if}
    </div>
    {#if last}
      <Part
        title={m.admin_backups_list()}
        help={owner ? m.admin_backups_away_owner() : m.admin_backups_away_admin()}
      >
        <Rows label={m.admin_backups_list()} items={backups.rows} key={({ name }) => name} {row} {action} />
      </Part>
    {/if}
    <Part title={m.admin_restore()} help={m.admin_restore_lead()}>
      <ol>
        <li>{m.admin_restore_stop()} <code>docker compose stop</code></li>
        <li>
          {m.admin_restore_run()}
          <code>docker compose run --rm battuta restore {last?.name ?? "battuta-….db"}</code>
        </li>
        <li>{m.admin_restore_start()} <code>docker compose up -d</code></li>
      </ol>
      <p>{m.admin_restore_safe()}</p>
      <p>{m.admin_restore_look()}</p>
    </Part>
  {/if}
</Frame>

<style>
  .make {
    display: grid;
    gap: 1rem;
  }

  /* It is there before it says something, or nobody would hear it. */
  .make p:empty {
    position: absolute;
  }

  .name {
    font-size: 1.0625rem;
  }

  ol {
    display: grid;
    gap: 0.75rem;
    margin: 0.5rem 0;
    padding-left: 1.5rem;
    list-style: decimal;
  }

  li::marker {
    font-weight: 800;
  }

  code {
    display: block;
    overflow-wrap: anywhere;
    font-size: 1.125rem;
    user-select: all;
  }

  p {
    max-width: 46rem;
  }
</style>
