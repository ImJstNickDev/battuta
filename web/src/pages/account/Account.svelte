<script lang="ts">
  import { leave, logout } from "../../api/client";
  import Ask from "../../look/Ask.svelte";
  import Field from "../../look/Field.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { Attempt } from "./attempt.svelte";
  import Browsers from "./Browsers.svelte";
  import { door } from "./enter.svelte";
  import Part from "./Part.svelte";
  import Passkeys from "./Passkeys.svelte";
  import YourName from "./YourName.svelte";
  import YourPassword from "./YourPassword.svelte";

  const me = $derived(app.info?.me);
  const ROLES = {
    owner: m.account_you_owner,
    admin: m.account_you_admin,
    user: () => "",
  };

  const leaving = new Attempt();
  const erasing = new Attempt({ wrong_credentials: m.account_yours_wrong });
  let password = $state("");
  /** Of the password: each one signs the other browsers out. */
  let changes = $state(0);

  /** When the question closes: nobody who sits here later finds the password written. */
  const forgotten = () => () => {
    password = "";
    erasing.forget();
  };

  async function gone(erased: boolean): Promise<void> {
    if (app.info) await app.change({ ...app.info, me: null }, erased);
  }

  /** Whoever sits here next finds nothing. Only what the server never got stays, for its person. */
  const out = () =>
    leaving.run(async () => {
      const left = await app.unsent();
      await logout();
      await gone(left === 0);
      door.left = left;
    });

  const erase = () =>
    erasing.run(async () => {
      await leave({ password });
      await gone(true);
    });
</script>

<!-- What a person can do with their account. Only for somebody who is signed in. -->
{#if me}
  <Part title={m.account_you({ name: me.name })} help={ROLES[me.role]()}>
    {#if me.role !== "user"}<TextButton href="/admin" label={m.admin_name()} />{/if}
    <TextButton label={m.account_out()} onpress={() => void out()} />
    <p role="alert">{leaving.said}</p>
    <YourName name={me.name} />
  </Part>
  <YourPassword name={me.name} onchanged={() => (changes += 1)} />
  <Passkeys name={me.name} />
  {#key changes}<Browsers />{/key}
  {#if me.role === "owner"}
    <Part title={m.account_leave()} help={m.account_leave_owner()} />
  {:else}
    <Part title={m.account_leave()}>
      <Ask
        label={m.account_leave_go()}
        question={m.account_leave_ask({ name: me.name })}
        more={m.account_leave_more()}
        yes={m.account_leave_yes()}
        onyes={erase}
      >
        <div {@attach forgotten}>
          <Field
            label={m.account_yours()}
            type="password"
            name="password"
            autocomplete="current-password"
            error={erasing.shown}
            bind:value={password}
          />
        </div>
      </Ask>
    </Part>
  {/if}
{/if}
