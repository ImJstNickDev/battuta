<script lang="ts">
  import { go } from "../../app/router.svelte";
  import { login, resetPassword } from "../../api/client";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { Attempt } from "./attempt.svelte";
  import Climb, { inside } from "./Climb.svelte";
  import { door, enter } from "./enter.svelte";
  import Guest from "./Guest.svelte";
  import Entry from "./Entry.svelte";
  import Link from "./Link.svelte";
  import { isLong } from "./rules";

  let password = $state("");
  let wrong = $state("");
  /** The password that the link has given: it works once, and then only signing in is left. */
  let given: string | undefined;

  const shortest = $derived(app.info?.password ?? 15);
  const attempt = new Attempt({
    weak_password: m.account_password_weak,
    bad_token: m.account_link_wrong_more,
  });

  function write(): void {
    wrong = "";
    attempt.forget();
  }

  async function change(token: string, name: string): Promise<void> {
    wrong = isLong(password, shortest) ? "" : m.account_password_short({ count: shortest });
    if (wrong) return;
    let told = false;
    const done = await attempt.run(async () => {
      if (given === undefined) await resetPassword({ token, password });
      given ??= password;
      told = await enter(await login({ name, password: given }), 1);
    });
    if (done && !told) go("/", true);
  }
</script>

<Link kind="reset">
  {#snippet open(secret, name)}
    {@const who = name ?? ""}
    {#if door.waiting}
      <Guest />
    {:else}
      <Climb
        title={m.account_reset({ name: who })}
        name={m.account_reset_name()}
        lead="{m.account_password_more()} {m.account_reset_more()}"
        steps={inside()}
        here={0}
        label={m.account_go()}
        busy={attempt.held}
        onsubmit={() => void change(secret, who)}
      >
        {#snippet kept()}
          <input class="unseen" name="username" autocomplete="username" value={who} readonly tabindex="-1" aria-hidden="true" />
        {/snippet}
        <Entry
          label={m.account_password()}
          asked
          bind:value={password}
          name="new-password"
          autocomplete="new-password"
          secret
          {shortest}
          first
          error={wrong || attempt.said}
          shown={wrong || attempt.shown}
          oninput={write}
        />
      </Climb>
    {/if}
  {/snippet}
</Link>
