<script lang="ts">
  import { go } from "../../app/router.svelte";
  import type { Section, Unit } from "../../learn/types";
  import { m } from "../../paraglide/messages";
  import { named } from "./items";
  import TextButton from "../../look/TextButton.svelte";

  interface Props {
    unit?: Unit;
    section: Section;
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
    {#if unit}<TextButton label={m.path_skip_unit({ name: named(unit.names) })} onpress={() => go(`/type/skip:${unit.id}`)} />{/if}
    <TextButton label={m.path_skip_section({ name: named(section.names) })} onpress={() => go(`/type/skip:${section.id}`)} />
    <TextButton label={m.path_cancel()} onpress={cancel} />
  </p>
</div>

<style>
  .ways {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1.5rem;
  }
</style>
