<script lang="ts">
  import { tick } from "svelte";
  import { rename } from "../../api/client";
  import Field from "../../look/Field.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { Attempt } from "./attempt.svelte";
  import { isName } from "./rules";
  import Trouble from "./Trouble.svelte";

  interface Props {
    name: string;
  }

  const { name }: Props = $props();

  let open = $state(false);
  let done = $state(false);
  let wanted = $state("");
  let password = $state("");
  let wrong = $state(false);
  let place: HTMLElement;

  const attempt = new Attempt({
    bad_name: m.account_name_wrong,
    name_taken: m.account_name_taken,
    wrong_credentials: m.account_yours_wrong,
  });
  /** Which of the two fields the trouble is about: the rest is said below both. */
  const about = $derived(
    attempt.code === "wrong_credentials"
      ? "password"
      : attempt.code === "bad_name" || attempt.code === "name_taken"
        ? "name"
        : "",
  );

  async function turn(to: boolean): Promise<void> {
    open = to;
    if (to) done = false;
    [wanted, password, wrong] = [to ? name : "", "", false];
    attempt.forget();
    await tick();
    const first = place.querySelector<HTMLElement>("input, button");
    first?.focus();
    if (first instanceof HTMLInputElement) first.select();
  }

  async function onsubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    wrong = !isName(wanted);
    if (wrong) return;
    const changed = await attempt.run(async () => {
      const kept = await rename({ name: wanted, password });
      if (app.info?.me) await app.change({ ...app.info, me: { ...app.info.me, name: kept } });
    });
    if (!changed) return;
    done = true;
    await turn(false);
  }
</script>

<div bind:this={place}>
  {#if open}
    <form {onsubmit}>
      <Field
        label={m.account_you_new()}
        name="username"
        autocomplete="username"
        required
        help={m.account_name_more()}
        error={about === "name" ? attempt.said : wrong ? m.account_name_wrong() : undefined}
        bind:value={wanted}
      />
      <Field
        label={m.account_yours()}
        type="password"
        name="password"
        autocomplete="current-password"
        required
        error={about === "password" ? attempt.said : undefined}
        bind:value={password}
      />
      <Trouble attempt={about ? undefined : attempt} />
      <SpaceBar submit alone label={m.account_yours_go()} busy={attempt.held} />
      <TextButton label={m.app_leave()} onpress={() => void turn(false)} />
    </form>
  {:else}
    <TextButton label={m.account_you_rename()} onpress={() => void turn(true)} />
  {/if}
  <div aria-live="polite" aria-atomic="true">{done ? m.account_you_renamed({ name }) : ""}</div>
</div>
