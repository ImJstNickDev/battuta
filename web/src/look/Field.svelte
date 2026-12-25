<script lang="ts">
  import { untrack } from "svelte";
  import type { HTMLInputAttributes } from "svelte/elements";
  import { m } from "../paraglide/messages";
  import TextButton from "./TextButton.svelte";

  /** `name`, `autocomplete`, `required`, `minlength` and the others go to the browser as they are. */
  interface Props
    extends Omit<HTMLInputAttributes, "value" | "type" | "oninput" | "oninvalid" | "class" | "id"> {
    label: string;
    value?: string | number | undefined;
    /** With `number`, the value is a number, or nothing. */
    type?: "text" | "password" | "number" | "time" | "date" | "search";
    /** More than one line to write in. */
    lines?: number;
    help?: string;
    /** What is wrong and what to do. It takes the focus, unless a field above is wrong too. */
    error?: string | undefined;
  }

  let {
    label,
    value = $bindable(),
    type = "text",
    lines = 1,
    help = "",
    error,
    ...rest
  }: Props = $props();

  const id = $props.id();
  // svelte-ignore non_reactive_update
  let field: HTMLInputElement | HTMLTextAreaElement;
  let shown = $state(false);
  /** What the browser would say in a window of its own, until something is written. */
  let missing = $state("");

  const wrong = $derived(missing || error);
  const told = $derived([wrong && `${id}-error`, help && `${id}-help`].filter(Boolean).join(" "));

  /** What was wrong already when the page opened does not take the focus. */
  let before = untrack(() => wrong);
  $effect(() => {
    const news = wrong && wrong !== before;
    before = wrong;
    if (!news) return;
    const first = field.form?.querySelector("[aria-invalid]") ?? field;
    if (first === field) field.focus();
  });

  /** A password in sight goes back to dots before the browser offers to remember it. */
  const hide = () => (shown = false);
  $effect(() => {
    const { form } = field;
    form?.addEventListener("submit", hide);
    return () => form?.removeEventListener("submit", hide);
  });

  function oninput(): void {
    missing = "";
    if (type !== "number") value = field.value;
    else value = field.value === "" ? undefined : (field as HTMLInputElement).valueAsNumber;
  }

  function oninvalid(event: globalThis.Event): void {
    event.preventDefault();
    const { validity, validationMessage } = field;
    const { min, max } = rest;
    if (validity.valueMissing) missing = m.app_field_missing();
    else if (validity.tooShort) missing = m.app_field_short({ count: rest.minlength ?? 0 });
    else if ((validity.rangeUnderflow || validity.rangeOverflow) && min != null && max != null)
      missing = m.app_field_range({ min: String(min), max: String(max) });
    else missing = validationMessage;
  }

  const common = $derived({
    id,
    oninput,
    oninvalid,
    "aria-invalid": wrong ? ("true" as const) : undefined,
    "aria-describedby": told || undefined,
  });
</script>

<!-- A white band to write in. The band leans, what is written does not. -->
<div class="field {type}" class:tall={lines > 1} style:--lines={lines}>
  <label for={id}>{label}</label>
  <div class="band" class:wrong>
    {#if lines > 1}
      <textarea {...rest as object} {...common} bind:this={field} rows={lines} value={value ?? ""}></textarea>
    {:else}
      <input
        {...type === "password" && { autocapitalize: "off", autocorrect: "off", spellcheck: false }}
        {...rest}
        {...common}
        bind:this={field}
        type={shown ? "text" : type}
        value={value ?? ""}
      />
    {/if}
    {#if type === "password"}
      <TextButton
        label={shown ? m.app_hide() : m.app_show()}
        about={m.app_password()}
        onpress={() => (shown = !shown)}
      />
    {/if}
  </div>
  <div class="error" id="{id}-error" aria-live="assertive" aria-atomic="true">{wrong}</div>
  {#if help}<p id="{id}-help">{help}</p>{/if}
</div>

<style>
  .field {
    max-width: 32rem;
  }

  .tall {
    max-width: 48rem;
  }

  /* The same words as above a Choice: they stand together on a page. */
  label {
    font-size: 1.5rem;
    font-weight: 800;
    letter-spacing: -0.01em;
    line-height: 1.2;
  }

  .error {
    font-weight: 700;
  }

  .band {
    /* How far its top corner goes to the left of its foot. */
    --out: calc(3.5rem * 5 / 12);

    position: relative;
    z-index: 0;
    display: flex;
    gap: 1rem;
    align-items: center;
    margin: 0.75rem 0 0.5rem;
    padding: 0 calc(var(--out) + 0.25rem) 0 var(--out);
    color: var(--on-strike);
  }

  .band::before {
    position: absolute;
    z-index: -1;
    inset: 0;
    background: var(--strike);
    content: "";
    transform: skewX(var(--lean));
    /* It leans without leaving its box. */
    margin: 0 calc(var(--out) / 2);
  }

  /* A thick edge says it to who does not read the words yet. */
  .wrong::before {
    border-bottom: 6px solid var(--done);
  }

  .band:has(:is(input, textarea):focus-visible)::before {
    outline: 4px solid var(--ink);
    outline-offset: 4px;
  }

  .band :global(.link) {
    --ink: var(--on-strike);
  }

  .field :is(input, textarea) {
    flex: 1;
    min-width: 0;
    width: 100%;
    height: 3.5rem;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    outline: none;
    appearance: none;
    background: none;
    color: inherit;
    caret-color: var(--you-on-strike);
    /* White is white in both themes: what the browser draws has to be dark. */
    color-scheme: light;
    font: 500 1.5rem / 1.35 "Atkinson Next", sans-serif;
  }

  @media (forced-colors: active) {
    .band:not(:has(:focus-visible))::before {
      outline: 2px solid ButtonText;
    }

    .field :is(input, textarea) {
      color-scheme: light dark;
    }
  }

  .number input {
    width: 7rem;
  }

  :is(.number, .time, .date) .band {
    width: fit-content;
  }

  /* The browser paints a box of its own behind what it has filled in. */
  input:autofill {
    background-clip: text;
    -webkit-text-fill-color: var(--on-strike);
  }

  /* The cross that empties a search, in our ink: the one of the browser is blue. */
  input::-webkit-search-cancel-button {
    width: 1rem;
    height: 1rem;
    margin-left: 0.75rem;
    appearance: none;
    background: var(--on-strike);
    clip-path: polygon(16% 0, 50% 34%, 84% 0, 100% 16%, 66% 50%, 100% 84%, 84% 100%, 50% 66%, 16% 100%, 0 84%, 34% 50%, 0 16%);
    cursor: pointer;
  }

  input::-ms-reveal {
    display: none;
  }

  .tall textarea {
    height: auto;
    padding: 0.75rem 0;
    line-height: 1.4;
    resize: none;
  }

  .tall .band {
    --out: calc((var(--lines) * 1.4 * 1.5rem + 1.5rem) * 5 / 12);
  }

  /* No room for two slopes: at the right the band goes out of the window. */
  @media (max-width: 640px) {
    .tall .band {
      padding-right: 0;
    }

    .tall .band::before {
      margin-right: calc(-1.5 * var(--out));
    }
  }
</style>
