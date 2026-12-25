<script lang="ts">
  import { type Snippet, tick } from "svelte";
  import { m } from "../paraglide/messages";
  import { toTitle } from "./focus";
  import TextButton from "./TextButton.svelte";
  import Upright from "./Upright.svelte";

  interface Props {
    /** The word that opens the question, and what it is about, for who listens. */
    label: string;
    about?: string;
    /** "Remove Marta?" */
    question: string;
    /** What will be lost. */
    more?: string;
    /** What happens: "Remove Marta". */
    yes: string;
    /** What stays as it is. */
    no?: string;
    /** The question closes when it is over. If it fails, or answers `false`, the question stays. */
    onyes: () => unknown;
    /** What has to be written before: a field, which has the focus. */
    children?: Snippet;
  }

  const {
    label,
    about = "",
    question,
    more = "",
    yes,
    no = m.app_leave(),
    onyes,
    children,
  }: Props = $props();

  const id = $props.id();
  let open = $state(false);
  let busy = $state(false);
  // svelte-ignore non_reactive_update
  let place: HTMLElement | null;

  /** Opens or closes, and the focus goes along: `beside` has it when this place is gone. */
  async function turn(to: boolean, beside?: HTMLElement | null): Promise<void> {
    open = to;
    await tick();
    const button = place ? place.querySelector<HTMLElement>("input, button") : beside;
    if (button?.isConnected) button.focus();
    else toTitle();
  }

  async function agree(): Promise<void> {
    if (busy) return;
    const row = place?.closest("li");
    const [after, before] = [row?.nextElementSibling, row?.previousElementSibling];
    const beside = after?.querySelector("button") ?? before?.querySelector("button");
    busy = true;
    try {
      if ((await onyes()) === false) return;
      await turn(false, beside);
    } finally {
      busy = false;
    }
  }

  function onkeydown(event: KeyboardEvent): void {
    if (event.key === "Enter" && event.target instanceof HTMLInputElement) void agree();
    if (event.key !== "Escape" || busy) return;
    event.stopPropagation();
    void turn(false);
  }
</script>

<!-- A question before something that cannot be undone, in the page. The answer that does nothing
     comes first, and has the focus. -->
<div class="ask" class:open bind:this={place}>
  {#if open}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div role="group" aria-labelledby="{id}-question" aria-describedby={more ? `${id}-more` : undefined} {onkeydown}>
      <p class="question" id="{id}-question">{question}</p>
      {#if more}<p id="{id}-more">{more}</p>{/if}
      {#if children}<div class="before">{@render children()}</div>{/if}
      <div class="answers">
        <button type="button" class="no" onclick={() => void turn(false)}><Upright text={no} /></button>
        <button type="button" aria-disabled={busy} onclick={agree}><Upright text={yes} /></button>
      </div>
    </div>
  {:else}<TextButton {label} {about} onpress={() => void turn(true)} />{/if}
</div>

<style>
  .open {
    width: 100%;
    padding: 0.5rem 0;
  }

  .question {
    font-size: 1.75rem;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }

  .question + p {
    max-width: 46rem;
    margin-top: 0.375rem;
  }

  .before {
    margin-top: 0.875rem;
  }

  .answers {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem 4px;
    margin: 0.875rem 0 0 1.25rem;
  }

  button {
    min-height: 3rem;
    padding: 0.375rem 1.25rem;
    background: var(--later);
    color: var(--ink);
    font-weight: 700;
    line-height: 1.2;
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  button:hover {
    background: color-mix(in oklab, var(--later), var(--ink) 14%);
  }

  .no,
  .no:hover {
    background: var(--done);
    color: var(--on-done);
  }
</style>
