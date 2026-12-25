<script lang="ts">
  import { inFigures, vowelIn } from "../../app/numbers";
  import { region } from "../../app/region";
  import Ask from "../../look/Ask.svelte";
  import Field from "../../look/Field.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import Part from "../account/Part.svelte";
  import { copyOf, touched, until } from "./data";
  import Offline from "./Offline.svelte";

  const signed = $derived(app.info?.me != null);

  let making = $state(false);
  async function copy(): Promise<void> {
    making = true;
    try {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await copyOf(app));
      link.download = `battuta-${app.today}.json`;
      link.click();
      // Some browsers read it only after the click.
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    } finally {
      making = false;
    }
  }

  let day = $state<string | number | undefined>(app.today);
  let done = $state<"keys" | "everything">();
  const last = $derived(typeof day === "string" && day ? day : app.today);
  const named = $derived(
    new Intl.DateTimeFormat(region, { dateStyle: "long" }).format(new Date(`${last}T12:00`)),
  );
  // Read again with every run: the time that has passed counts too.
  const count = $derived(touched(app.runs, app.events, until(last, Date.now())));

  async function erase(what: "keys" | "everything"): Promise<void> {
    await app.erase(what, what === "keys" ? until(last, Date.now()) : Date.now());
    done = what;
  }
</script>

<div class="with">
  <div class="stack">
    <Part title={m.settings_copy()} help={m.settings_copy_help()}>
      {#if !signed}<TextButton label={m.settings_copy_get()} disabled={making} onpress={copy} />
      {:else if app.online}<TextButton label={m.settings_copy_get()} href="/api/export" />
      {:else}<p>{m.settings_copy_failed()}</p>{/if}
    </Part>
    <Offline />
  </div>
  <div class="stack">
    <Part title={m.settings_keys()} help={m.settings_keys_help()}>
      <Field type="date" label={m.settings_keys_until()} max={app.today} bind:value={day} />
      <Ask
        label={m.settings_keys_erase()}
        question={m.settings_keys_ask({ day: named, vowel: vowelIn(named) })}
        more={m.settings_keys_ask_more({ count, runs: inFigures(count) })}
        yes={m.settings_keys_erase()}
        onyes={() => erase("keys")}
      />
      <div aria-live="polite" aria-atomic="true">{done === "keys" ? m.settings_keys_done() : ""}</div>
    </Part>
    <Part title={m.settings_all()}>
      <Ask
        label={m.settings_all_erase()}
        question={m.settings_all_ask()}
        more={signed ? m.settings_all_more() : m.settings_all_more_guest()}
        yes={m.settings_all_erase()}
        onyes={() => erase("everything")}
      />
      <div aria-live="polite" aria-atomic="true">{done === "everything" ? m.settings_all_done() : ""}</div>
    </Part>
  </div>
</div>
<p class="more">
  <TextButton label={m.settings_privacy_name()} href="/privacy" />
  <TextButton label={m.settings_sources()} href="/sources" />
</p>

<style>
  .more {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem 2rem;
  }
</style>
