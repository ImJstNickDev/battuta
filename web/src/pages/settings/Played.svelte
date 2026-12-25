<script lang="ts">
  import Choice from "../../look/Choice.svelte";
  import Fingers from "../../look/Fingers.svelte";
  import Toggle from "../../look/Toggle.svelte";
  import type { Manner } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { keep } from "./keep";
  import Mistake from "./Mistake.svelte";
  import Small from "./Small.svelte";
  import Sounds from "./Sounds.svelte";

  const settings = $derived(app.settings);

  const MANNERS: readonly { value: Manner; label: string }[] = [
    { value: "stop", label: m.settings_mistake_stop() },
    { value: "flow", label: m.settings_mistake_flow() },
    { value: "word", label: m.settings_mistake_word() },
  ];
  const SIZES = [
    { value: 0.8, label: m.settings_size_small() },
    { value: 1, label: m.settings_size_usual() },
    { value: 1.3, label: m.settings_size_large() },
    { value: 1.7, label: m.settings_size_huge() },
  ];
  const HANDS = [
    { value: "always", label: m.settings_hands_always() },
    { value: "new", label: m.settings_hands_new() },
    { value: "never", label: m.settings_hands_never() },
  ] as const;
  const COUNTS = [
    { value: "row", label: m.settings_count_row() },
    { value: "speed", label: m.settings_count_speed() },
    { value: "none", label: m.settings_count_none() },
  ] as const;

  /** The page about the slow pairs leads here, and the question is far below the others. */
  function asked(question: Element): void {
    if (location.hash !== "#compare") return;
    question.querySelector<HTMLElement>(":checked")?.focus({ preventScroll: true });
    // A new page goes to its top first.
    requestAnimationFrame(() => question.scrollIntoView({ block: "center" }));
  }
</script>

<div class="mistakes">
  <Choice
    label={m.settings_mistake()}
    help={m.settings_mistake_help()}
    options={MANNERS}
    value={settings.manner}
    onchoose={keep("manner")}
  >
    {#snippet shown(value, on)}<Mistake manner={value} {on} />{/snippet}
  </Choice>
</div>
<div class="with">
  <div class="stack">
    <Fingers out={settings.fingers} onchoose={keep("fingers")} />
    <Choice
      label={m.settings_hands()}
      options={HANDS}
      value={settings.hands}
      onchoose={keep("hands")}
    />
    <Choice label={m.settings_size()} options={SIZES} value={settings.size} onchoose={keep("size")} />
    <Choice
      label={m.settings_count()}
      options={COUNTS}
      value={settings.count}
      onchoose={keep("count")}
    />
    <div {@attach asked}>
      <Toggle
        label={m.settings_compare()}
        help={m.settings_compare_help()}
        value={settings.compare}
        onchoose={keep("compare")}
      />
    </div>
  </div>
  {#if app.layout}<Small layout={app.layout} help={settings.hands} size={settings.size} />{/if}
  <div class="sounds"><Sounds /></div>
</div>

<style>
  /* Room for the ball above each line. */
  .mistakes {
    --answer: 5.25rem;
  }

  .sounds {
    --label: 1.5rem;
  }
</style>
