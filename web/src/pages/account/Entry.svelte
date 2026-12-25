<script lang="ts">
  import type { FullAutoFill } from "svelte/elements";
  import TextButton from "../../look/TextButton.svelte";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import { lengthOf } from "./rules";

  interface Props {
    label: string;
    /** The title of the page asks already: only who listens needs the label. */
    asked?: boolean;
    value: string;
    /** For the managers of passwords. */
    name: string;
    autocomplete: FullAutoFill;
    /** Shortest one, for a new password: the line fills while it is not there yet. */
    shortest?: number;
    secret?: boolean;
    /** The caret is here when the step opens. */
    first?: boolean;
    /** What is wrong and what to do, for who listens, and as it is shown when it counts. */
    error?: string;
    shown?: string;
    oninput?: () => void;
  }

  let {
    label,
    asked = false,
    value = $bindable(),
    name,
    autocomplete,
    shortest,
    secret = false,
    first = false,
    error = "",
    shown = error,
    oninput = () => {},
  }: Props = $props();

  const id = $props.id();
  const length = $derived(lengthOf(value));
  const share = $derived(shortest ? Math.min(1, length / shortest) : 0);
  let field: HTMLInputElement;
  let open = $state(false);

  // Without scrolling: the step is still on its way to its place.
  $effect(() => {
    if (first || error) field.focus({ preventScroll: true });
  });

  /** A password in sight goes back to dots before the browser offers to remember it. */
  const hide = () => (open = false);
  $effect(() => {
    const { form } = field;
    form?.addEventListener("submit", hide);
    return () => form?.removeEventListener("submit", hide);
  });
</script>

<!-- A line to write on the white step. -->
<div class="entry">
  <label for={id} class:unseen={asked}><Upright text={label} /></label>
  <div class="line" class:wrong={error} class:filling={shortest} style:--share={share}>
    <input
      {id}
      {name}
      {autocomplete}
      type={secret && !open ? "password" : "text"}
      autocapitalize={secret ? "off" : undefined}
      autocorrect="off"
      spellcheck="false"
      enterkeyhint="go"
      minlength={shortest}
      {...shortest && { passwordrules: `minlength: ${shortest};` }}
      aria-invalid={error ? "true" : undefined}
      aria-describedby={error ? `${id}-error` : shortest ? `${id}-count` : undefined}
      bind:this={field}
      bind:value
      {oninput}
    />
    {#if secret}
      <TextButton
        label={open ? m.app_hide() : m.app_show()}
        about={m.app_password()}
        onpress={() => (open = !open)}
      />
    {/if}
  </div>
  {#if error}
    <p class="error">
      <span class="unseen" id="{id}-error" role="alert">{error}</span>
      <span aria-hidden="true"><Upright text={shown} /></span>
    </p>
  {:else if shortest}
    <p id="{id}-count">
      <Upright
        text={share < 1
          ? m.account_length_left({ count: shortest - length })
          : m.account_length_done({ count: length })}
      />
    </p>
  {/if}
</div>

<style>
  /* An error belongs to the line above it. */
  .entry:has(.error) + :global(.entry) {
    margin-top: calc(8 * var(--d));
  }

  .entry {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
  }

  label,
  .entry :global(p) {
    font-size: max(1.0625rem, calc(20 * var(--d)));
    line-height: 1.25;
  }

  label,
  .entry .error {
    font-weight: 700;
  }

  /* What is on it stands up as one piece: the caret has to be straight. */
  .line {
    display: flex;
    gap: 1rem;
    align-items: center;
    margin-bottom: 0.5rem;
    border-bottom: 4px solid var(--on-strike);
  }

  .line > :global(*) {
    transform: skewX(calc(-1 * var(--lean)));
    transform-origin: 0 100%;
  }

  /* The line says where the caret is: a box around it would lean, or lie over the words. */
  .line:has(input:focus) {
    border-color: var(--you-on-strike);
  }

  .line input:focus-visible {
    outline: none;
  }

  .filling:has(input) {
    border-bottom: 0;
    padding-bottom: 0.5rem;
    background: linear-gradient(
        90deg,
        var(--you-on-strike) calc(100% * var(--share)),
        color-mix(in srgb, var(--on-strike) 22%, transparent) 0
      )
      0 100% / 100% 0.5rem no-repeat;
  }

  .line.wrong:has(input) {
    padding-bottom: 0;
    border-bottom: 8px solid var(--on-strike);
    background: none;
  }

  input {
    flex: 1;
    min-width: 0;
    width: 100%;
    height: max(2.75rem, calc(56 * var(--d)));
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    appearance: none;
    background: none;
    color: inherit;
    caret-color: var(--you-on-strike);
    /* White is white in both themes: what the browser draws has to be dark. */
    color-scheme: light;
    font: 700 max(1.5rem, calc(36 * var(--d))) / 1.3 "Atkinson Next", sans-serif;
    letter-spacing: -0.01em;
  }

  @media (max-width: 360px) {
    input {
      height: 2.375rem;
    }
  }

  /* The browser paints a box of its own behind what it has filled in. */
  input:autofill {
    background-clip: text;
    -webkit-text-fill-color: var(--on-strike);
  }

  input::-ms-reveal {
    display: none;
  }

  @media (forced-colors: active) {
    input {
      color-scheme: light dark;
    }
  }
</style>
