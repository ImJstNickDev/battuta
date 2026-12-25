<script lang="ts">
  import { named, ourName } from "../../app/names";
  import { part } from "../../app/part";
  import { go, hold } from "../../app/router.svelte";
  import { LANGUAGES, LAYOUTS, loadLayout } from "../../learn/content";
  import { recognised, systemOf } from "../../learn/layouts";
  import type { Layout } from "../../learn/types";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { prepare } from "../lesson/prepare";
  import Climb, { type Step } from "./Climb.svelte";
  import { layoutsLike } from "./keyboard";
  import Keys from "./Keys.svelte";
  import { afterLetters } from "./placing";
  import { forget, hasBegun, keep, kept, lookAround, type Place, PLACES, touchOnly } from "./progress";
  import Ready from "./Ready.svelte";
  import { inWords, languageTitle, titleOf } from "./words";

  /** The four questions, and what may come between two of them. */
  type Here = Place | "phone" | "other" | "list" | "show";
  /** On which step the ball stands meanwhile. */
  const STEP: Readonly<Record<Here, number>> = {
    phone: 0,
    language: 0,
    keyboard: 1,
    other: 1,
    list: 1,
    how: 2,
    show: 2,
    ready: 3,
  };

  const who = String(app.info?.me?.id ?? "guest");
  const before = kept(who, hasBegun(app.runs, app.events));
  let here = $state<Here>(touchOnly() ? "phone" : before.place);
  let { skip } = before;

  /** "No, in inglese" as long as they are few, then only the names. */
  const otherwise = (code: string): string =>
    LANGUAGES.length > 4 ? languageTitle(code) : m.start_language_no({ language: ourName(code) });
  /** Until somebody chooses, the settings hold what the browser suggests. */
  const { language } = $derived(app.settings);
  const layouts = Promise.all(
    layoutsLike(app.settings.layout, LAYOUTS, systemOf()).map((id) => loadLayout(id)),
  );
  const keyboards = part(() => Promise.all([layouts, recognised(LAYOUTS)]));
  const list = part(() => import("./List.svelte"));
  const show = part(() => import("./Show.svelte"));
  /** What a question needs: the one before stays until this is here. */
  const PARTS: Partial<Record<Here, () => unknown>> = { keyboard: keyboards, list, show };
  let failed = $state.raw<unknown>();
  // What shows the pages says it, and how to go on.
  const broken = (error: unknown): never => {
    throw error;
  };
  /** What the three keys write, when it is not what stands on them, or when we do not know them. */
  let written = $state.raw<readonly string[]>([]);
  let found = $state.raw<Layout>();
  /** Somebody would rather press the three keys than believe the browser. */
  let pressing = $state(false);

  const names = $derived<readonly Step[]>([
    { name: languageTitle(language), onchange: () => to("language") },
    { name: app.layout ? titleOf(app.layout) : "", onchange: () => to("keyboard") },
    { name: m.start_step_how() },
    { name: m.start_step_ready() },
  ]);
  const questions = [
    m.start_step_language(),
    m.start_step_keyboard(),
    m.start_step_how(),
    m.start_step_ready(),
  ];
  /** Answers behind, questions ahead, and the first letters at the top. */
  const steps = $derived<readonly Step[]>([
    ...questions.map((name, index) => (index < at ? (names[index] ?? { name }) : { name })),
    { name: named(app.course?.units[0]?.names ?? {}) },
  ]);
  const at = $derived(STEP[here]);

  let wanted: Here | undefined;
  async function bring(next: Here): Promise<void> {
    wanted = next;
    // If it fails, the question asks for it again, and says what went wrong.
    await hold(PARTS[next]?.()).catch(() => {});
    if (wanted !== next) return;
    here = next;
    const place = PLACES.find((one) => one === next);
    if (place) keep(who, { place, skip });
  }
  const to = (next: Here): void => void bring(next);

  function speak(code: string): void {
    app.set("language", code);
    to("keyboard");
  }

  function type(layout: Layout): void {
    app.set("layout", layout.id);
    to("how");
  }

  function press(): void {
    pressing = true;
    to("keyboard");
  }

  function begin(after: boolean): void {
    skip = after;
    to("ready");
  }

  // The answer about where to begin still changes the text: what it is made of is here already.
  $effect(() => {
    const unit = app.course && (skip ? afterLetters(app.course) : app.course.units[0]);
    return here === "ready" && unit ? prepare(`stop:${unit.stops[0]?.id}`) : undefined;
  });

  async function leave(): Promise<void> {
    const course = await app.courseIn(language);
    const unit = skip ? afterLetters(course) : course.units[0];
    if (!unit) return;
    await app.startAt(unit.id);
    forget(who);
    const { path } = app;
    const place = path?.stopsOf(path.unit)[path.at]?.place;
    go(place ? `/type/${place}` : "/", true);
  }
</script>

<svelte:window
  onkeydown={({ code }) => {
    // Only a real keyboard says which key it is.
    if (here === "phone" && code) to(before.place);
  }}
/>

{#if failed}
  {broken(failed)}
{:else if here === "phone"}
  <Climb
    title={m.start_phone()}
    lead={m.start_phone_more({ host: location.host })}
    steps={[{ name: "" }, ...(app.course?.units.slice(0, 4) ?? []).map(({ names }) => ({ name: named(names) }))]}
    here={0}
    answer={m.start_phone_answer()}
    label={m.start_phone_go()}
    onpress={() => {
      lookAround();
      go("/", true);
    }}
  >
    <TextButton label={m.start_phone_here()} onpress={() => to(before.place)} />
  </Climb>
{:else if here === "language"}
  <Climb
    title={m.start_language()}
    lead={m.start_language_more()}
    {steps}
    here={at}
    answer={languageTitle(language)}
    label={m.start_yes()}
    onpress={() => speak(language)}
  >
    {#each LANGUAGES as { code } (code)}
      {#if code !== language}
        <TextButton label={otherwise(code)} onpress={() => speak(code)} />
      {/if}
    {/each}
  </Climb>
{:else if here === "keyboard" || here === "list"}
  {#await keyboards() then [all, said]}
    {#if here === "keyboard"}
      <Keys
        layouts={all}
        recognised={pressing ? undefined : all.find(({ id }) => id === said)}
        onfound={type}
        ondifferent={(keys, layout) => {
          [written, found] = [keys, layout];
          to("other");
        }}
        onunknown={(keys) => {
          written = keys;
          to("list");
        }}
        onback={() => to("language")}
        onlist={() => {
          written = [];
          to("list");
        }}
      />
    {:else}
      {#await list() then { default: List }}
        <List layouts={all} {written} onfound={type} onkeys={press} />
      {:catch error}
        {broken(error)}
      {/await}
    {/if}
  {:catch error}
    {broken(error)}
  {/await}
{:else if here === "other"}
  <Climb
    title={m.start_other()}
    lead={m.start_other_more({ keys: inWords(written) })}
    {steps}
    here={at}
    answer={m.start_other_answer()}
    label={m.start_other_retry()}
    onpress={() => to("keyboard")}
  >
    <TextButton label={m.start_other_keep()} onpress={() => found && type(found)} />
  </Climb>
{:else if here === "how"}
  <Climb
    title={m.start_how()}
    lead={m.start_how_more()}
    {steps}
    here={at}
    answer={m.start_how_zero()}
    label={m.start_yes()}
    onpress={() => begin(false)}
  >
    <TextButton label={m.start_how_no()} onpress={() => to("show")} />
  </Climb>
{:else if here === "show"}
  {#await show() then { default: Show }}
    <Show {steps} here={at} onback={() => to("how")} onbegin={begin} />
  {:catch error}
    {broken(error)}
  {/await}
{:else if app.layout}
  <Ready layout={app.layout} onback={() => to("how")}
    ondone={() => {
      leave().catch((error: unknown) => (failed = error));
    }} />
{/if}
