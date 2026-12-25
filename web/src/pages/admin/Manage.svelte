<script lang="ts">
  import { tick } from "svelte";
  import { changeUser, getInvites, makeResetLink, removeUser, revokeInvite } from "../../api/client";
  import type { InviteRow } from "../../api/generated/InviteRow";
  import type { Link } from "../../api/generated/Link";
  import type { UserChange } from "../../api/generated/UserChange";
  import type { UserRow } from "../../api/generated/UserRow";
  import Ask from "../../look/Ask.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import Toggle from "../../look/Toggle.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { Asking } from "./asking.svelte";
  import { isOpen } from "./invites";
  import Wrong from "./Wrong.svelte";

  interface Props {
    user: UserRow;
    /** Only the owner makes administrators. */
    owner: boolean;
    /** With nothing, the person is gone. */
    onchange: (user: UserRow | undefined) => void;
    onlink: (link: Link) => void;
  }

  const { user, owner, onchange, onlink }: Props = $props();

  const asking = new Asking();
  let open = $state(false);
  /** The one that they came in with, while it still lets people in. */
  let invite = $state.raw<InviteRow>();
  let place: HTMLElement;

  async function turn(to: boolean): Promise<void> {
    open = to;
    if (to) void look();
    await tick();
    place.querySelector<HTMLElement>("input:checked, button")?.focus();
  }

  async function look(): Promise<void> {
    const invites = await getInvites().catch(() => []);
    invite = invites.find((one) => isOpen(one, Date.now()) && one.joined.includes(user.name));
  }

  async function revoke({ id }: InviteRow): Promise<void> {
    if (await asking.ask(() => revokeInvite(id))) invite = undefined;
  }

  /** The answer shows at once, and goes back if the server refuses it. */
  async function change(next: Partial<Pick<UserRow, keyof UserChange>>): Promise<void> {
    const before = user;
    const wanted = { role: null, suspended: null, unlisted: null, ...next };
    onchange({ ...user, ...next });
    if (!(await asking.ask(async () => onchange(await changeUser(user.id, wanted)))))
      onchange(before);
  }

  async function erase(): Promise<void> {
    if (await asking.ask(() => removeUser(user.id))) onchange(undefined);
  }
</script>

<!-- What an administrator can do about somebody. It opens below their row. -->
<div class="manage" class:open bind:this={place}>
  {#if open}
    {#if owner}
      <Toggle
        label={m.admin_person_administers()}
        help={m.admin_person_administers_help()}
        bind:value={
          () => user.role === "admin",
          (yes) => void change({ role: yes ? "admin" : "user" })
        }
      />
    {/if}
    <Toggle
      label={m.admin_person_enters()}
      help={m.admin_person_enters_help()}
      bind:value={
        () => !user.suspended,
        (yes) => void change({ suspended: !yes })
      }
    />
    {#if app.info?.boards}
      <p>
        <TextButton
          label={user.unlisted ? m.admin_person_list() : m.admin_person_unlist()}
          onpress={() => void change({ unlisted: !user.unlisted })}
        />
      </p>
    {/if}
    <div role="status">
      {#if user.suspended && invite}
        {@const way = invite}
        <p>{m.admin_person_invite()}</p>
        <TextButton label={m.admin_invite_revoke_yes()} onpress={() => void revoke(way)} />
      {/if}
    </div>
    {#if asking.wrong}<Wrong text={asking.wrong} />{/if}
    <p>
      <TextButton
        label={m.admin_person_reset()}
        onpress={() => void asking.ask(async () => onlink(await makeResetLink(user.id)))}
      />
    </p>
    <Ask
      label={m.admin_person_erase()}
      question={m.admin_person_erase_ask({ name: user.name })}
      more={invite && !user.suspended
        ? `${m.admin_person_erase_more()} ${m.admin_person_invite()}`
        : m.admin_person_erase_more()}
      yes={m.admin_person_erase()}
      onyes={erase}
    />
    <p><TextButton label={m.admin_close()} about={user.name} onpress={() => void turn(false)} /></p>
  {:else}
    <TextButton label={m.admin_person_change()} about={user.name} onpress={() => void turn(true)} />
  {/if}
</div>

<style>
  .open {
    display: grid;
    gap: 1rem;
    width: 100%;
    padding: 0.5rem 0 1.5rem;
  }

  /* Nothing has happened yet: it takes no room, and neither does the gap around it. */
  [role="status"]:empty {
    display: none;
  }
</style>
