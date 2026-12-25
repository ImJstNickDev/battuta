<script lang="ts">
  import { tick } from "svelte";
  import { getInvites, makeInvite, revokeInvite } from "../../api/client";
  import type { InviteRow } from "../../api/generated/InviteRow";
  import type { Link } from "../../api/generated/Link";
  import type { Role } from "../../api/generated/Role";
  import Ask from "../../look/Ask.svelte";
  import Choice from "../../look/Choice.svelte";
  import Field from "../../look/Field.svelte";
  import { toTitle } from "../../look/focus";
  import Rows from "../../look/Rows.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { Asking } from "./asking.svelte";
  import Frame from "./Frame.svelte";
  import { isOpen } from "./invites";
  import Once from "./Once.svelte";
  import Part from "./Part.svelte";
  import { dateOf, momentOf, namesOf } from "./say";
  import Wrong from "./Wrong.svelte";

  /** As many as they are. */
  const ANY = 0;
  const USES = [
    ...[1, 5, 30].map((count) => ({ value: count, label: m.admin_invite_uses_limit({ count }) })),
    { value: ANY, label: m.admin_invite_uses_any() },
  ];
  const DAYS = [1, 7, 30, 365].map((count) => ({
    value: count,
    label: m.admin_invite_days_limit({ count }),
  }));
  const ROLES: readonly { value: Role; label: string }[] = [
    { value: "user", label: m.admin_invite_role_user() },
    { value: "admin", label: m.admin_invite_role_admin() },
  ];

  const owner = $derived(app.info?.me?.role === "owner");
  const now = new Date();

  const reading = new Asking();
  const making = new Asking();
  const revoking = new Asking();
  let rows = $state.raw<readonly InviteRow[]>();
  let made = $state.raw<Link>();
  let closed = $state(false);

  let uses = $state(1);
  let days = $state(7);
  let role = $state<Role>("user");
  let note = $state("");

  const open = $derived(rows?.filter((row) => isOpen(row, now.getTime())));
  const over = $derived(rows?.filter((row) => !isOpen(row, now.getTime())) ?? []);

  const read = () => reading.ask(async () => (rows = await getInvites()));
  void read();

  function make(event: SubmitEvent): void {
    event.preventDefault();
    void making.ask(async () => {
      made = await makeInvite({ role, note, days, uses: uses === ANY ? null : uses });
    });
  }

  function back(): void {
    made = undefined;
    note = "";
    void read();
    void tick().then(toTitle);
  }

  async function revoke({ id }: InviteRow): Promise<void> {
    if (await revoking.ask(() => revokeInvite(id))) await read();
  }

  const forWhom = (count: number | null) => m.admin_invite_for({ count: count ?? ANY });

  function stateOf(row: InviteRow): string {
    if (row.revoked) return m.admin_invite_revoked();
    if (row.max_uses !== null && row.uses >= row.max_uses) return m.admin_invite_full();
    const day = dateOf(row.expires_at, now);
    return row.expires_at > now.getTime()
      ? m.admin_invite_until({ day })
      : m.admin_invite_expired({ day });
  }

  /** What stands below the name of an invite. */
  function about(row: InviteRow): string {
    const joined = m.admin_invite_joined({ count: row.uses });
    return [
      // Without a note, only its moment says which one it is.
      row.note
        ? forWhom(row.max_uses)
        : m.admin_invite_made({ moment: momentOf(row.created_at, now) }),
      stateOf(row),
      row.role === "admin" && m.admin_invite_admin(),
      // Whoever has erased their account has still used it, but has no name any more.
      row.joined.length > 0
        ? m.admin_log_about({ what: joined, subject: namesOf(row.joined) })
        : joined,
    ]
      .filter(Boolean)
      .map((part) => `${part}.`)
      .join(" ");
  }
</script>

{#snippet row(invite: InviteRow)}
  <b>{invite.note || forWhom(invite.max_uses)}</b>
  {about(invite)}
{/snippet}

{#snippet action(invite: InviteRow)}
  {#if owner || invite.role === "user"}
    <Ask
      label={m.admin_invite_revoke()}
      about={invite.note || forWhom(invite.max_uses)}
      question={m.admin_invite_revoke_ask()}
      more={m.admin_invite_revoke_more()}
      yes={m.admin_invite_revoke_yes()}
      onyes={() => revoke(invite)}
    />
  {/if}
{/snippet}

{#if made}
  <Frame
    part="invites"
    title={m.admin_link_invite()}
    lead={m.admin_link_invite_lead({
      uses: forWhom(uses === ANY ? null : uses),
      day: dateOf(made.expires_at, now),
    })}
  >
    <Once url={made.url} back={m.admin_link_back_invites()} onback={back} />
  </Frame>
{:else}
  <Frame
    part="invites"
    title={m.admin_invites_title()}
    lead={m.admin_invites_lead()}
    {reading}
    onagain={read}
  >
    <form onsubmit={make}>
      <Choice label={m.admin_invite_uses()} options={USES} bind:value={uses} />
      <Choice label={m.admin_invite_days()} options={DAYS} bind:value={days} />
      {#if owner}
        <Choice label={m.admin_invite_role()} options={ROLES} bind:value={role} />
      {/if}
      <Field
        label={m.admin_invite_note()}
        help={m.admin_invite_note_help()}
        maxlength={200}
        autocomplete="off"
        bind:value={note}
      />
      <div class="make">
        <SpaceBar submit alone label={m.admin_invite_make()} busy={making.busy} />
        <p>{m.admin_invite_child()}</p>
        {#if making.wrong}<Wrong text={making.wrong} />{/if}
      </div>
    </form>

    {#if open}
      <Part title={m.admin_invites_open()}>
        {#if revoking.wrong}<Wrong afloat text={revoking.wrong} />{/if}
        <Rows
          label={m.admin_invites_open()}
          items={open}
          key={({ id }) => id}
          {row}
          {action}
          none={m.admin_invites_none()}
        />
      </Part>
    {/if}
    {#if over.length > 0}
      <div class="closed">
        <p>
          <TextButton
            label={closed
              ? m.admin_invites_closed_hide()
              : m.admin_invites_closed({ count: over.length })}
            onpress={() => (closed = !closed)}
          />
        </p>
        {#if closed}
          <Rows label={m.admin_invites_closed_title()} items={over} key={({ id }) => id} {row} />
        {/if}
      </div>
    {/if}
  </Frame>
{/if}

<style>
  form {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 34rem), 1fr));
    gap: 2rem 3rem;
    align-items: start;
  }

  .closed {
    display: grid;
    gap: 1rem;
  }

  .make {
    display: grid;
    grid-column: 1 / -1;
    gap: 1rem;
  }
</style>
