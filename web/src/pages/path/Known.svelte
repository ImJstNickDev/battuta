<script lang="ts">
  import { go } from "../../app/router.svelte";
  import type { Section, Unit } from "../../learn/types";
  import { m } from "../../paraglide/messages";
  import TextButton from "../../look/TextButton.svelte";

  interface Props {
    unit?: Unit;
    /** A branch is chosen for what is in it: nobody jumps over all of it. */
    section: Section | undefined;
    oncancel: () => void;
  }

  const { unit, section, oncancel }: Props = $props();

  /** The word that opened this: the focus goes back there. */
  const before = document.activeElement;

  function cancel(): void {
    if (before instanceof HTMLElement) before.focus();
    oncancel();
  }
</script>

<!-- What a jump costs, before it begins. -->
<div role="group" aria-label={m.path_known()} {@attach (box) => box.querySelector("button")?.focus()}>
  <p>{m.path_known_more()}</p>
  <p class="ways">
    {#if unit}<TextButton label={m.path_skip_unit()} onpress={() => go(`/type/skip:${unit.id}`)} />{/if}
    {#if section}<TextButton label={m.path_skip_section()} onpress={() => go(`/type/skip:${section.id}`)} />{/if}
    <TextButton label={m.path_cancel()} onpress={cancel} />
  </p>
</div>

<style>
  .ways {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1.5rem;
    /* As the lines above: further on there are the jumps of the ball. */
    max-width: max(40rem, calc(720 * var(--d)));
  }
</style>
