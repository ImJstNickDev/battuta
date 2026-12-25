<script lang="ts">
  import { LANGUAGES, LAYOUTS } from "../../learn/content";
  import type { Course } from "../../learn/types";
  import Choice from "../../look/Choice.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { getLocale } from "../../paraglide/runtime";
  import { app } from "../../state/app.svelte";
  import { ownName } from "../account/languages";
  import { chosenNow, filter, runsNow } from "./filter.svelte";
  import { kindIn, kindName } from "./kinds";

  const { course }: { course: Course | undefined } = $props();

  const now = $derived(chosenNow());
  /** Only what has been typed can be chosen, and what is chosen now. */
  const languages = $derived(
    LANGUAGES.filter(
      ({ code }) => code === now.language || app.runs.some((run) => run.language === code),
    ),
  );
  const layouts = $derived(
    LAYOUTS.filter(({ id }) => id === now.layout || app.runs.some((run) => run.layout === id)),
  );
  const kinds = $derived(course ? [...new Set(runsNow(now).map(kindIn(course)))] : []);

  const PERIODS = [
    { value: 0, label: m.me_period_all() },
    { value: 90, label: m.me_period_days({ count: 90 }) },
    { value: 30, label: m.me_period_days({ count: 30 }) },
  ] as const;

  const layoutName = (id: string) => {
    const name = layouts.find((one) => one.id === id)?.name;
    return name?.[getLocale()] ?? name?.["en"] ?? id;
  };

  let open = $state(false);
  const chosen = $derived(
    [
      PERIODS.find(({ value }) => value === filter.period)?.label,
      languages.length > 1 && ownName(now.language),
      layouts.length > 1 && layoutName(now.layout),
      now.kind && kindName(now.kind),
    ]
      .filter(Boolean)
      .join(", "),
  );
</script>

<div class="filter">
  <p>
    {chosen}.
    <TextButton
      label={open ? m.me_filter_close() : m.me_filter_open()}
      onpress={() => (open = !open)}
    />
  </p>
  {#if open}
    <Choice label={m.me_filter_period()} options={PERIODS} bind:value={filter.period} />
    {#if languages.length > 1}
      <Choice
        label={m.me_filter_language()}
        options={languages.map(({ code }) => ({ value: code, label: ownName(code) }))}
        bind:value={() => now.language, (code) => (filter.language = code)}
      />
    {/if}
    {#if layouts.length > 1}
      <Choice
        label={m.me_filter_layout()}
        options={layouts.map(({ id }) => ({ value: id, label: layoutName(id) }))}
        bind:value={() => now.layout, (id) => (filter.layout = id)}
      />
    {/if}
    {#if kinds.length > 1 || now.kind}
      <Choice
        label={m.me_filter_kind()}
        options={[
          { value: "" as const, label: m.me_filter_all() },
          ...kinds.map((kind) => ({ value: kind, label: kindName(kind) })),
        ]}
        bind:value={filter.kind}
      />
    {/if}
  {/if}
</div>

<style>
  .filter {
    display: grid;
    gap: 1.5rem;
  }
</style>
