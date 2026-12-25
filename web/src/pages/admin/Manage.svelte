<script lang="ts">
  import { tick } from "svelte";
  import { changeUser, makeResetLink, removeUser } from "../../api/client";
  import type { Link } from "../../api/generated/Link";
  import type { UserChange } from "../../api/generated/UserChange";
  import type { UserRow } from "../../api/generated/UserRow";
  import Ask from "../../look/Ask.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import Toggle from "../../look/Toggle.svelte";
  import { m } from "../../paraglide/messages";
  import { Asking } from "./asking.svelte";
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
  let place: HTMLElement;

  async function turn(to: boolean): Promise<void> {
    open = to;
    await tick();
    place.querySelector<HTMLElement>("input:checked, button")?.focus();
  }

  /** The answer shows at once, and goes back if the server refuses it. */
  async function change(wanted: UserChange, next: Partial<UserRow>): Promise<void> {
    const before = user;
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
          (yes) => {
            const role = yes ? "admin" : "user";
            void change({ role, suspended: null }, { role });
          }
        }
      />
    {/if}
    <Toggle
      label={m.admin_person_enters()}
      help={m.admin_person_enters_help()}
      bind:value={
        () => !user.suspended,
        (yes) => void change({ role: null, suspended: !yes }, { suspended: !yes })
      }
    />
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
      more={m.admin_person_erase_more()}
      yes={m.admin_person_erase_yes({ name: user.name })}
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
</style>
