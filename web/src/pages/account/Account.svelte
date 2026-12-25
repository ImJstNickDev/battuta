<script lang="ts">
  import type { Snippet } from "svelte";
  import { leave, logout } from "../../api/client";
  import Ask from "../../look/Ask.svelte";
  import Field from "../../look/Field.svelte";
  import Name from "../../look/Name.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { Attempt } from "./attempt.svelte";
  import Browsers from "./Browsers.svelte";
  import { door } from "./enter.svelte";
  import Part from "./Part.svelte";
  import Passkeys from "./Passkeys.svelte";
  import Trouble from "./Trouble.svelte";
  import YourName from "./YourName.svelte";
  import YourPassword from "./YourPassword.svelte";

  /** The questions about the person among the others: they stand below the name. */
  const { children }: { children: Snippet } = $props();

  const me = $derived(app.info?.me);
  const { ball, title, plate } = $derived(app.settings);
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
  <div class="with">
    <div class="stack">
      <section aria-label={m.account_you({ name: me.name })}>
        <!-- As the others see it. -->
        <Name me name={me.name} {ball} {title} {plate}>{ROLES[me.role]()}</Name>
        <div class="do">
          <YourName name={me.name} />
          <TextButton label={m.account_you_look()} href="/shop" />
          {#if me.role !== "user"}<TextButton href="/admin" label={m.admin_name()} />{/if}
          <TextButton label={m.account_out()} onpress={() => void out()} />
        </div>
        <Trouble attempt={leaving} />
      </section>
      {@render children()}
    </div>
    <div class="stack">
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
    </div>
  </div>
{/if}

<style>
  .do {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem 2rem;
    align-items: baseline;
    margin-top: 1rem;
  }

  /* Its fields need the whole line. */
  .do > :global(:has(form)) {
    flex: 1 0 100%;
  }
</style>
