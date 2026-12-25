<script lang="ts" module>
  import type { Me } from "../../api/generated/Me";

  /** One for each step. */
  export type Question = "token" | "name" | "password" | "language";

  export interface Answers {
    readonly token: string;
    readonly name: string;
    readonly password: string;
    readonly language: string;
  }
</script>

<script lang="ts">
  import { onMount, type Snippet, untrack } from "svelte";
  import { readToken } from "../../api/client";
  import { ourName, ownName } from "../../app/names";
  import { go } from "../../app/router.svelte";
  import { toTitle } from "../../look/focus";
  import TextButton from "../../look/TextButton.svelte";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import { getLocale, type Locale, locales } from "../../paraglide/runtime";
  import { app } from "../../state/app.svelte";
  import { Attempt } from "./attempt.svelte";
  import Climb, { type Step } from "./Climb.svelte";
  import { door, enter } from "./enter.svelte";
  import Entry from "./Entry.svelte";
  import Guest from "./Guest.svelte";
  import { isLong, isName } from "./rules";
  import { secretIn, takeSecret, typedBefore } from "./secret";

  interface Props {
    /** For the tab of the browser. */
    tab: string;
    questions: readonly Question[];
    /** In place of the usual words, on the first step. */
    title: string;
    lead: string;
    told?: Snippet;
    /** The secret of the link, when it has been read already. */
    secret?: string;
    create: (answers: Answers) => Promise<Me>;
  }

  const { tab, questions, title, lead, told, secret = "", create }: Props = $props();

  const before = typedBefore();
  // The password is not kept anywhere: whoever had written one writes it again.
  let here = $state(Math.min(before.here ?? 0, untrack(() => questions.indexOf("password"))));
  let token = $derived(secret || (before.token ?? ""));
  let name = $state(before.name ?? "");
  let password = $state("");
  let language = $state<Locale>(getLocale());

  const question = $derived(questions[here] ?? "name");
  const last = $derived(here === questions.length - 1);
  const shortest = $derived(app.info?.password ?? 15);

  const attempt = new Attempt({
    bad_token: m.account_token_wrong,
    bad_name: m.account_name_wrong,
    name_taken: m.account_name_taken,
    weak_password: m.account_password_weak,
    // Somebody has been faster.
    not_found: m.account_owned_more,
  });
  /** Which answer the server refuses. */
  const REFUSED: Partial<Record<string, Question>> = {
    bad_token: "token",
    bad_name: "name",
    name_taken: "name",
    weak_password: "password",
  };
  /** Refused here, before the server hears of it. */
  let wrong = $state("");
  const error = $derived(wrong || attempt.said);
  const shown = $derived(wrong || attempt.shown);

  const TITLES: Record<Question, () => string> = {
    token: () => title,
    name: m.account_name_ask,
    password: m.account_password_ask,
    language: m.account_language,
  };
  const LEADS: Record<Question, () => string> = {
    token: () => lead,
    name: m.account_name_more,
    password: m.account_password_more,
    language: m.account_language_more,
  };
  const NAMES: Record<Question, () => string> = {
    token: m.account_step_token,
    name: m.account_step_name,
    password: m.account_step_password,
    language: m.account_step_language,
  };

  /** How the path goes on after the questions, the same in every language. */
  const LETTERS = ["F, J", "D, K", "S, L"];
  const steps = $derived<readonly Step[]>([
    ...questions.map((one, index) => ({
      name: one === "name" && index < here ? name.trim() : NAMES[one](),
      onchange: () => to(index),
    })),
    ...LETTERS.slice(0, Math.max(1, 5 - questions.length)).map((letters) => ({ name: letters })),
  ]);
  const behind = (one: Question) => {
    const place = questions.indexOf(one);
    return place >= 0 && place < here;
  };

  function to(place: number): void {
    write();
    here = place;
  }

  function paste(): void {
    const found = takeSecret();
    if (!found) return;
    token = found;
    here = 0;
    void onsubmit();
  }

  onMount(() => {
    if (questions[0] !== "token") return;
    // Only the language has changed: the code has been looked at already.
    if (location.hash || !before.here) paste();
    addEventListener("hashchange", paste);
    return () => removeEventListener("hashchange", paste);
  });

  // Here there is no field to take the focus.
  $effect(() => {
    if (question === "language") toTitle();
  });

  function check(): string {
    if (question === "token") {
      token = secretIn(token);
      return token ? "" : m.account_token_missing();
    }
    if (question === "name") return isName(name) ? "" : m.account_name_wrong();
    if (question === "password")
      return isLong(password, shortest) ? "" : m.account_password_short({ count: shortest });
    return "";
  }

  async function onsubmit(): Promise<void> {
    wrong = check();
    if (wrong) return;
    if (last) await finish();
    else if (question !== "token" || (await attempt.run(() => readToken({ token })))) here += 1;
  }

  async function finish(): Promise<void> {
    const done = await attempt.run(async () => {
      await enter(await create({ token, name, password, language }));
    });
    if (!done) {
      const place = questions.indexOf(REFUSED[attempt.code ?? ""] ?? question);
      if (place >= 0) here = place;
      return;
    }
    if (questions.includes("language")) app.set("locale", language);
    if (language === getLocale()) go("/", true);
    // It is read again in the other language, and finds where to go.
    else history.replaceState(null, "", "/");
  }

  function write(): void {
    wrong = "";
    attempt.forget();
  }

  /** Where there is a field, its form hears Enter: whoever has pressed it so far goes on here too. */
  function onkeydown(event: KeyboardEvent): void {
    if (event.key !== "Enter" || event.repeat || question !== "language" || door.waiting) return;
    if (event.target instanceof Element && event.target.closest("a, button")) return;
    event.preventDefault();
    if (!attempt.held) void onsubmit();
  }

  const seen = $derived({ error, shown, oninput: write });
</script>

<svelte:window {onkeydown} />

{#snippet kept()}
  <!-- Whoever keeps the passwords finds both together, on the last step too. -->
  {#if behind("name")}
    <input class="unseen" name="username" autocomplete="username" value={name} readonly tabindex="-1" aria-hidden="true" />
  {/if}
  {#if behind("password")}
    <input class="unseen" type="password" name="new-password" autocomplete="new-password" value={password} readonly tabindex="-1" aria-hidden="true" />
  {/if}
{/snippet}

{#if door.waiting}
  <Guest />
{:else}
  <Climb
    title={here === 0 ? title : TITLES[question]()}
    name={tab}
    lead={here === 0 ? lead : LEADS[question]()}
    {...here === 0 && told && { told }}
    typed={{ here, token, name }}
    {steps}
    {here}
    label={!last ? m.account_next() : question === "language" ? m.account_begin_space() : m.account_begin()}
    busy={attempt.held}
    onsubmit={() => void onsubmit()}
    {kept}
  >
    {#if question === "token"}
      <Entry label={m.account_token()} bind:value={token} name="token" autocomplete="off" first {...seen} />
    {:else if question === "name"}
      <Entry
        label={m.account_name()}
        asked={here > 0}
        bind:value={name}
        name="username"
        autocomplete="username"
        first
        {...seen}
      />
    {:else if question === "password"}
      <Entry
        label={m.account_password()}
        asked
        bind:value={password}
        name="new-password"
        autocomplete="new-password"
        secret
        {shortest}
        first
        {...seen}
      />
    {:else}
      <div class="language">
        <h2 lang={language}><Upright text={ownName(language)} /></h2>
        {#each locales.filter((code) => code !== language) as code (code)}
          <p>
            <TextButton
              label={locales.length > 4 ? ownName(code) : m.account_language_no({ language: ourName(code) })}
              onpress={() => (language = code)}
            />
          </p>
        {/each}
        <div class="unseen" aria-live="assertive" aria-atomic="true">{error}</div>
        {#if error}<p class="error" aria-hidden="true"><Upright text={shown} /></p>{/if}
      </div>
    {/if}
  </Climb>
{/if}

<style>
  .language p:not(.error) {
    /* One line stands up as one piece. */
    transform: skewX(calc(-1 * var(--lean)));
    transform-origin: 0 0;
  }

  /* Many of them share their lines: the button stays in sight. */
  .language:has(p:nth-of-type(4)) p:not(.error) {
    display: inline-block;
    margin-right: 1.25rem;
  }

  .language h2 {
    --letters: 8;
  }

  .language .error {
    margin-top: 0.25rem;
    font-weight: 700;
  }
</style>
