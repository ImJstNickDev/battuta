<script lang="ts">
  import { Typing, WRONG } from "../../engine/typing";
  import type { Manner } from "../../model";
  import { m } from "../../paraglide/messages";
  import { byItself } from "./byItself.svelte";
  import Line from "./Line.svelte";

  const { manner, on }: { manner: Manner; on: boolean } = $props();

  const slip = m.settings_mistake_slip();
  /** Only where the text goes on does the same hand go on typing. */
  const keys = $derived(slip + (manner === "flow" ? m.settings_mistake_after() : ""));

  // The mistake needs a moment to be seen.
  const typed = byItself(
    () => keys.length,
    (index) => (index === slip.length ? 700 : 170),
    () => on,
  );
  const typing = $derived.by(() => {
    const line = new Typing(m.settings_mistake_text(), manner);
    for (const key of keys.slice(0, typed.count)) line.type(key);
    return line;
  });
  const wrong = $derived(
    new Set(typing.cells.flatMap((_, index) => (typing.mark(index) === WRONG ? index : []))),
  );
</script>

<!-- What a mistake does, typed by the engine of the lessons. -->
<div {@attach typed.seen}><Line letters={typing.cells} at={typing.position} {wrong} /></div>

<style>
  div {
    font-size: clamp(1.75rem, 3.4vw, 3rem);
  }
</style>
