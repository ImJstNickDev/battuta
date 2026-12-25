<script lang="ts">
  import Page from "../../app/Page.svelte";
  import Rows from "../../look/Rows.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { linked } from "./contact";

  /** Days without coming back after which a session ends: `LASTS` in server/src/accounts/sessions.rs. */
  const DAYS = 90;

  const KEPT = [
    [m.settings_privacy_typed(), m.settings_privacy_typed_how()],
    [m.settings_privacy_chosen(), m.settings_privacy_chosen_how()],
    [m.settings_privacy_account(), m.settings_privacy_account_how()],
    [m.settings_privacy_devices(), m.settings_privacy_devices_how({ days: DAYS })],
    [m.settings_privacy_reminder(), m.settings_privacy_reminder_how()],
    [m.settings_privacy_address(), m.settings_privacy_address_how()],
  ] as const;
  const SEEN = [
    [m.settings_privacy_you(), "", m.settings_privacy_you_link()],
    [m.settings_privacy_others(), m.settings_privacy_others_how()],
    [m.settings_privacy_admin(), m.settings_privacy_admin_how()],
    [m.settings_privacy_link(), m.settings_privacy_link_how()],
    [m.settings_privacy_host(), m.settings_privacy_host_how()],
  ] as const;

  const contact = $derived(app.info?.contact ?? "");
  const runs = $derived(app.info?.me != null && app.info.me.role !== "user");
</script>

{#snippet row([what, how, link]: readonly [string, string, string?])}
  <b>{what}</b>
  <p>{how}{#if link}<a href="/settings/data">{link}</a>{/if}</p>
{/snippet}

<Page ground="lilac" here="settings" title={m.settings_privacy()} name={m.settings_privacy_name()} lead={m.settings_privacy_lead()}>
  <div class="beside">
    <section>
      <h2>{m.settings_privacy_who()}</h2>
      <Rows label={m.settings_privacy_who()} items={SEEN} key={([what]) => what} {row} />
    </section>
    <section>
      <h2>{m.settings_privacy_kept()}</h2>
      <Rows label={m.settings_privacy_kept()} items={KEPT} key={([what]) => what} {row} />
    </section>
  </div>
  <section>
    <h2>{m.settings_privacy_where()}</h2>
    <p>{m.settings_privacy_where_how()}</p>
    {#if app.info?.guests}<p>{m.settings_privacy_guest()}</p>{/if}
  </section>
  <section>
    <h2>{m.settings_privacy_contact()}</h2>
    {#if contact}
      <p class="contact">
        {#each linked(contact) as { text, href }, index (index)}{#if href}<a {href}>{text}</a>{:else}{text}{/if}{/each}
      </p>
    {:else}<p>{m.settings_privacy_contact_none()}</p>{/if}
    {#if runs}<p><a href="/admin/installation">{m.settings_privacy_contact_admin()}</a></p>{/if}
  </section>
</Page>

<style>
  .beside {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 34rem), 1fr));
    gap: 2.5rem 4rem;
  }

  section {
    max-width: 52rem;
  }

  h2 {
    margin-bottom: 0.5rem;
    font-size: max(1.75rem, calc(36 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.05;
  }

  section > p + p {
    margin-top: 0.5rem;
  }

  .contact {
    white-space: pre-line;
    overflow-wrap: anywhere;
  }
</style>
