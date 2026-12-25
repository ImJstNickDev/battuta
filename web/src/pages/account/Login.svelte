<script lang="ts">
  import { onMount, tick } from "svelte";
  import { answerPasskeyLogin, askPasskeyLogin, login } from "../../api/client";
  import type { PasskeyQuestion } from "../../api/generated/PasskeyQuestion";
  import { inFigures } from "../../app/numbers";
  import { toTitle } from "../../look/focus";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { Attempt } from "./attempt.svelte";
  import Climb, { inside } from "./Climb.svelte";
  import Command from "./Command.svelte";
  import { door, enter } from "./enter.svelte";
  import Entry from "./Entry.svelte";
  import Guest from "./Guest.svelte";
  import { answerWith, hasPasskeys, offersInside } from "./passkeys";
  import { inShell } from "./rules";
  import { typedBefore } from "./secret";

  let name = $state(typedBefore().name ?? "");
  let password = $state("");
  let missing = $state<"name" | "password">();
  let lost = $state(false);

  const typed = new Attempt({ wrong_credentials: m.account_login_wrong });
  const pressed = new Attempt({
    wrong_credentials: m.account_passkey_wrong,
    cancelled: m.account_passkey_cancelled,
  });

  async function onsubmit(): Promise<void> {
    // The words of an error need the room that the command has taken.
    lost = false;
    missing = !name.trim() ? "name" : password ? undefined : "password";
    if (!missing) await typed.run(async () => enter(await login({ name, password })));
  }

  /** Who listens hears the other words from their title. */
  async function turn(): Promise<void> {
    lost = !lost;
    await tick();
    toTitle();
  }

  function write(): void {
    missing = undefined;
    typed.forget();
  }

  /** Milliseconds: the server waits five minutes for an answer. */
  const FRESH = 270_000;
  /** Nothing where the installation, or the browser, cannot have passkeys. */
  let question = $state.raw<PasskeyQuestion>();
  let offer: AbortController | undefined;
  /** Some keys answer by themselves: one that was refused would come back for ever. */
  let refused = false;
  let stale: ReturnType<typeof setTimeout> | undefined;

  function withdraw(): void {
    clearTimeout(stale);
    offer?.abort();
    offer = undefined;
  }

  /** Keeps a question ready, so that one press is enough, and lets the field offer it too. */
  async function prepare(): Promise<void> {
    withdraw();
    const mine = new AbortController();
    offer = mine;
    try {
      const asked = await askPasskeyLogin();
      if (mine.signal.aborted) return;
      question = asked;
      stale = setTimeout(() => void prepare(), FRESH);
      if (refused || !(await offersInside())) return;
      await answer(asked, await answerWith(asked, mine.signal));
    } catch {
      // Without a question there is no button, and nobody has asked for anything yet.
    }
  }

  /** `quietly`: chosen inside the field, and the browser has the answer already. */
  async function answer(asked: PasskeyQuestion, quietly?: object): Promise<void> {
    const done = await pressed.run(async () => {
      const credential = quietly ?? (await answerWith(asked));
      await enter(await answerPasskeyLogin(asked.id, { name: null, credential }));
    });
    if (done) return;
    refused = quietly !== undefined;
    void prepare();
  }

  function press(): void {
    if (!question) return;
    // The browser listens to one question at a time.
    withdraw();
    void answer(question);
  }

  onMount(() => {
    if (hasPasskeys()) void prepare();
    return withdraw;
  });

  /** The administrators can say how to reach them. */
  const contact = $derived(app.info?.contact.trim().replace(/\.$/u, ""));
  /** Exercises of somebody who could play here without an account, until today. */
  const count = $derived(app.info?.guests === false && !app.info.me ? app.runs.length : 0);
  const lead = $derived(
    (app.gone
      ? [m.account_again_more(), app.waiting > 0 && m.app_failed_more()]
      : [
          count > 0 && m.account_closed_more({ count, runs: inFigures(count) }),
          count === 0 && app.info?.guests === false && m.account_login_what(),
          contact ? m.account_login_ask({ contact }) : m.account_login_more(),
        ]
    )
      .filter(Boolean)
      .join(" "),
  );
  /** Whoever was signed out from elsewhere has not asked for this page. */
  const title = $derived(app.gone ? m.account_again() : count > 0 ? m.account_closed() : m.account_login());
  const whom = $derived(contact ? m.account_lost_contact({ contact }) : m.account_lost_more());
  const inName = $derived(missing === "name" ? m.account_login_name_missing() : "");
  const inPassword = $derived(missing === "password" ? m.account_login_password_missing() : "");
</script>

{#snippet told()}
  {#if lost}
    <Command text="docker compose exec battuta /battuta reset-link {inShell(name.trim() || m.account_lost_name())}" />
  {/if}
  <div class="others">
    {#if question && !lost}
      <TextButton label={m.account_passkey_use()} onpress={press} />
    {/if}
    <TextButton label={lost ? m.account_lost_back() : m.account_lost()} onpress={() => void turn()} />
    {#if count > 0 && !lost}
      <TextButton label={m.settings_part_data()} href="/settings/data" />
    {/if}
  </div>
  <p class="error" role="status">{pressed.shown}</p>
{/snippet}

{#if door.waiting}
  <Guest />
{:else}
  <Climb
    title={lost ? m.account_lost() : title}
    name={m.account_in()}
    lead={lost ? whom : door.left > 0 ? m.account_out_left({ count: door.left }) : lead}
    {told}
    typed={{ name }}
    steps={inside()}
    here={0}
    need={lost ? 325 : 350}
    label={m.account_go()}
    busy={typed.held || pressed.busy}
    onsubmit={() => void onsubmit()}
  >
    <Entry
      label={m.account_name()}
      bind:value={name}
      name="username"
      autocomplete="username webauthn"
      first
      error={inName}
      oninput={write}
    />
    <Entry
      label={m.account_password()}
      bind:value={password}
      name="password"
      autocomplete="current-password"
      secret
      error={inPassword || typed.said}
      shown={inPassword || typed.shown}
      oninput={write}
    />
  </Climb>
{/if}

<style>
  .others {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.75rem;
    /* The curve of the ball passes at the right. */
    max-width: max(24rem, calc(560 * var(--d)));
    margin-top: calc(10 * var(--d));
    font-size: max(1.125rem, calc(23 * var(--d)));
  }

  .error {
    font-weight: 700;
  }

  /* It is there before it says something, or nobody would hear it. */
  .error:empty {
    position: absolute;
  }
</style>
