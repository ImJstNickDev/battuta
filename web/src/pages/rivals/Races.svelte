<script lang="ts">
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import Field from "../../look/Field.svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import { m } from "../../paraglide/messages";
  import Gate from "./Gate.svelte";
  import { room } from "./room.svelte";
  import { MOST, myself } from "./said";
  import Track from "./Track.svelte";

  /** Of a code. */
  const LETTERS = 5;

  let written = $state("");
  const code = $derived(written.replaceAll(/\s/gu, "").toLowerCase());
  // svelte-ignore non_reactive_update
  let form: HTMLFormElement;

  function onsubmit(event: SubmitEvent): void {
    event.preventDefault();
    if (!code) void room.make();
    else if (code.length >= LETTERS) go(`/race/${code}`);
  }

  /** The bar is the button here too. In the middle of a code it is only a space. */
  function onkeydown(event: KeyboardEvent): void {
    if (event.key !== " " || event.repeat || (code && code.length < LETTERS)) return;
    event.preventDefault();
    form.requestSubmit();
  }

  /** Whoever has a code types it, wherever the focus is. */
  function find({ key, ctrlKey, altKey, metaKey, target }: KeyboardEvent): void {
    if (!/^[a-z]$/iu.test(key) || ctrlKey || altKey || metaKey || target instanceof HTMLInputElement) return;
    form?.querySelector("input")?.focus();
  }
</script>

<svelte:window onkeydown={find} />

<Gate>
  <Page ground="pink" here="rivals" title={m.rivals_race()} lead={m.rivals_race_lead({ most: MOST })}>
    <form {onsubmit} bind:this={form}>
      <SpaceBar alone submit label={code ? m.rivals_race_enter() : m.rivals_race_make()} busy={room.busy} />
      <div aria-live="assertive" aria-atomic="true">{room.problem}</div>
      <Field
        label={m.rivals_race_have()}
        help={m.rivals_race_have_help()}
        bind:value={written}
        {onkeydown}
        autocomplete="off"
        autocapitalize="off"
        spellcheck={false}
      />
    </form>
    <Track lanes={[{ id: 0, person: myself(), me: true, at: 0 }]} room={MOST} label={m.rivals_race()} />
  </Page>
</Gate>

<style>
  form {
    display: grid;
    gap: 2rem;
  }

  /* Two ways in, side by side: the lanes stay in the window. */
  @media (min-width: 60rem) {
    form {
      grid-template-columns: auto minmax(0, 1fr);
      gap: 0.75rem calc(80 * var(--d));
      align-items: center;
    }

    [aria-live] {
      grid-row: 2;
      grid-column: 1 / -1;
    }
  }
</style>
