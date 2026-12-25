<script lang="ts">
  import { tick, untrack } from "svelte";
  import { changePassword, getPasskeys } from "../../api/client";
  import Field from "../../look/Field.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { Attempt } from "./attempt.svelte";
  import { daysAgo } from "./days";
  import { door } from "./enter.svelte";
  import Part from "./Part.svelte";
  import { isLong, lengthOf } from "./rules";
  import Trouble from "./Trouble.svelte";

  interface Props {
    name: string;
    /** The other browsers have been signed out. */
    onchanged: () => void;
  }

  const { name, onchanged }: Props = $props();

  const shortest = $derived(app.info?.password ?? 15);
  /** Somebody else may have used the link first: the server says so for a month. */
  const link = $derived.by(() => {
    const reset = app.info?.me?.reset;
    if (!reset) return "";
    const day = daysAgo(reset.at, Date.now());
    const last =
      reset.by === null
        ? m.account_yours_link_server({ day })
        : m.account_yours_link({ day, by: reset.by });
    return reset.count > 1 ? `${last} ${m.account_yours_links({ count: reset.count })}` : last;
  });
  let open = $state(false);
  let done = $state(false);
  /** Whoever got in could have left one behind, and a new password does not close it. */
  let keys = $state(false);
  let current = $state("");
  let password = $state("");
  let short = $state(false);
  // svelte-ignore non_reactive_update
  let form: HTMLFormElement;
  let place: HTMLElement;

  const attempt = new Attempt({
    wrong_credentials: m.account_yours_wrong,
    weak_password: m.account_password_weak,
  });
  /** Which of the two fields the trouble is about: the rest is said below both. */
  const about = $derived(
    attempt.code === "wrong_credentials" ? "current" : attempt.code === "weak_password" ? "new" : "",
  );

  /** It is far down the page, and whoever has been brought here has to see it. */
  function show(): void {
    // A new page goes to its top first.
    if (door.link) requestAnimationFrame(() => place.scrollIntoView({ block: "center" }));
    door.link = false;
  }

  const length = $derived(lengthOf(password));
  const rule = $derived(
    length === 0
      ? m.account_password_short({ count: shortest })
      : length < shortest
        ? m.account_length_left({ count: shortest - length })
        : m.account_length_done({ count: length }),
  );

  async function turn(to: boolean): Promise<void> {
    open = to;
    if (to) done = false;
    [current, password, short] = ["", "", false];
    attempt.forget();
    await tick();
    if (to) form.querySelector<HTMLElement>("input:not(.unseen)")?.focus();
    else place.querySelector("button")?.focus();
  }

  async function onsubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    short = !isLong(password, shortest);
    if (short || !(await attempt.run(() => changePassword({ current, password })))) return;
    keys = await getPasskeys().then((rows) => rows.length > 0, () => false);
    done = true;
    onchanged();
    await turn(false);
  }
</script>

<div bind:this={place} {@attach () => untrack(show)}>
  <Part title={m.account_yours()} help={link}>
    {#if open}
      <form bind:this={form} {onsubmit}>
        <input class="unseen" name="username" autocomplete="username" value={name} readonly tabindex="-1" aria-hidden="true" />
        <Field
          label={m.account_yours_now()}
          type="password"
          name="password"
          autocomplete="current-password"
          required
          error={about === "current" ? attempt.said : undefined}
          bind:value={current}
        />
        <Field
          label={m.account_yours_new()}
          type="password"
          name="new-password"
          autocomplete="new-password"
          required
          help={rule}
          error={about === "new"
            ? attempt.said
            : short
              ? m.account_password_short({ count: shortest })
              : undefined}
          bind:value={password}
        />
        <Trouble attempt={about ? undefined : attempt} />
        <SpaceBar submit alone label={m.account_yours_go()} busy={attempt.held} />
        <TextButton label={m.app_leave()} onpress={() => void turn(false)} />
      </form>
    {:else}
      <TextButton label={m.account_yours_change()} onpress={() => void turn(true)} />
    {/if}
    <div aria-live="polite" aria-atomic="true">{done ? (keys ? m.account_yours_done_keys() : m.account_yours_done()) : ""}</div>
  </Part>
</div>
