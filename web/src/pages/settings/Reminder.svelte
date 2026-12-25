<script lang="ts">
  import { ApiError, getPush } from "../../api/client";
  import type { PushInfo } from "../../api/generated/PushInfo";
  import { hourOf, momentsFrom, power, remindAt, stopReminding } from "../../app/reminder";
  import Choice from "../../look/Choice.svelte";
  import { m } from "../../paraglide/messages";
  import { getLocale } from "../../paraglide/runtime";
  import { app } from "../../state/app.svelte";
  import Part from "../account/Part.svelte";

  const NEVER = "never";
  const HOURS = Array.from({ length: 18 }, (_, index) => index + 6);

  const me = $derived(app.info?.me?.id);

  let can = $state(power());
  let info: PushInfo | undefined;
  let hour = $state<string>();
  let failed = $state("");

  const format = new Intl.DateTimeFormat(getLocale(), { hour: "numeric" });
  const named = (at: number): string =>
    format.resolvedOptions().hour12 ? format.format(new Date(2026, 0, 1, at)) : String(at);
  const options = [
    { value: NEVER, label: m.reminder_never() },
    ...HOURS.map((at) => ({ value: `${String(at).padStart(2, "0")}:00`, label: named(at) })),
  ];

  const help = $derived.by(() => {
    if (me === undefined) return m.reminder_account();
    if (can === "home") return m.reminder_home();
    if (can === "insecure") return m.reminder_insecure();
    if (can === "none") return m.reminder_none();
    if (can === "refused") return m.reminder_refused();
    const asks = kept === NEVER && Notification.permission === "default";
    return asks ? `${m.reminder_help()} ${m.reminder_permission()}` : m.reminder_help();
  });

  // The answer may change in the settings of the browser, while this page is open.
  const look = (): void => void (can = power());
  $effect(() => {
    if (!("permissions" in navigator)) return;
    const looking = new AbortController();
    void navigator.permissions.query({ name: "notifications" }).then((permission) => {
      permission.addEventListener("change", look, { signal: looking.signal });
      return undefined;
    });
    return () => looking.abort();
  });

  /** What the server knows. */
  let kept = $state<string>(NEVER);
  let working = false;

  /** The hour of the other browsers, while this one has none. */
  let elsewhere = $state<string | null>();

  const coming = $derived.by(() => {
    if (kept === NEVER) return elsewhere ? m.reminder_elsewhere({ hour: named(Number.parseInt(elsewhere, 10)) }) : "";
    const at = named(Number.parseInt(kept, 10));
    const typed = app.runs.some(({ day }) => day === app.today);
    const [first] = momentsFrom(new Date(), kept);
    return !typed && first?.day === app.today
      ? m.reminder_today({ hour: at })
      : m.reminder_tomorrow({ hour: at });
  });

  $effect(() => {
    if (me === undefined || can !== "able") return;
    void begin(me);
  });

  async function begin(person: number): Promise<void> {
    try {
      await read(person);
      // Somebody may have been faster than the server.
      if (!working) hour = kept;
    } catch (error) {
      say(error);
    }
  }

  async function read(person: number): Promise<PushInfo> {
    info = await getPush();
    kept = hourOf(info, person) ?? NEVER;
    elsewhere = info.time;
    return info;
  }

  /** With the arrows somebody goes over several hours: only where they stop is sent. */
  async function choose(): Promise<void> {
    if (working || me === undefined) return;
    working = true;
    failed = "";
    try {
      const known = info ?? (await read(me));
      for (let next = hour; next && next !== kept; next = hour) {
        if (next === NEVER) {
          await stopReminding();
          await read(me);
        } else can = await remindAt(next, known, me);
        // Closed without an answer, or refused.
        if (next !== NEVER && Notification.permission !== "granted") {
          failed = m.reminder_unanswered();
          break;
        }
        kept = next;
      }
    } catch (error) {
      say(error);
    }
    hour = kept;
    working = false;
  }

  function say(error: unknown): void {
    failed = error instanceof ApiError ? m.reminder_offline() : m.reminder_failed();
  }
</script>

{#if me !== undefined && can === "able"}
  <div>
    <Choice
      short
      label={m.reminder_when()}
      {help}
      {options}
      bind:value={hour}
      onchoose={choose}
    />
    <p role="status">{failed || coming}</p>
  </div>
{:else}
  <Part title={m.reminder_name()} {help} />
{/if}

<style>
  [role="status"] {
    max-width: 46rem;
    margin-top: 1rem;
  }

  /* It is there before it says something, or nobody would hear it. */
  [role="status"]:empty {
    position: absolute;
  }
</style>
