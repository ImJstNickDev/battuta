<script lang="ts">
  import { tick } from "svelte";
  import { LANGUAGES, LAYOUTS, loadLayout } from "../../learn/content";
  import { systemOf } from "../../learn/layouts";
  import Choice from "../../look/Choice.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { ownName } from "../account/languages";
  import { ASKED, isAsked, layoutOf, layoutsLike, type Pressed } from "../start/keyboard";
  import { titleOf } from "../start/words";
  import Board from "./Board.svelte";
  import Code from "./Code.svelte";
  import { keep } from "./keep";
  import { inOurs } from "./names";

  const settings = $derived(app.settings);
  const path = $derived(app.path);
  const layout = $derived(app.layout);

  const DIGITS = [
    { value: "row", label: m.settings_digits_row() },
    { value: "keypad", label: m.settings_digits_keypad() },
  ] as const;
  const TYPED = LANGUAGES.map(({ code }) => ({ value: code, label: ownName(code) }));
  const codes = $derived(
    (app.course?.branches ?? [])
      .filter(({ family }) => family?.id === "code")
      .map(({ id, names }) => ({ value: id.split(".").at(-1) ?? id, label: inOurs(names) })),
  );
  const here = $derived.by(() => {
    if (!path) return "";
    if (path.finished) return m.settings_language_over();
    return m.settings_language_here({ unit: inOurs(path.unit.names) });
  });

  /** Those of this computer, and the one in use. They keep their places while somebody chooses. */
  const ours = new Set(layoutsLike(app.settings.layout, LAYOUTS, systemOf()));
  let all = $state(false);
  let keyboards: HTMLElement | undefined;
  const options = $derived(
    LAYOUTS.filter(({ id }) => all || ours.has(id)).map((one) => ({
      value: one.id,
      label: all ? inOurs(one.name) : titleOf(one),
    })),
  );

  /** The presses so far, while the keyboard is being found out. */
  let pressed = $state.raw<readonly Pressed[]>();
  let found = $state("");

  const struck = $derived(
    pressed && Object.fromEntries(pressed.map(({ key }, index) => [ASKED[index], key === "Dead" ? "´" : key])),
  );
  const told = $derived(
    pressed ? m.settings_layout_press({ number: pressed.length + 1 }) : found,
  );

  function find(): void {
    [pressed, found] = [[], ""];
  }

  function onkeydown(event: KeyboardEvent): void {
    const { code, key } = event;
    if (!pressed || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (key === "Escape") pressed = undefined;
    if (!pressed || key === "Tab") return;
    const press = { code, key };
    if (!isAsked(press, pressed.length)) return;
    // It would press the button that has the focus, or open the search of Firefox.
    event.preventDefault();
    pressed = [...pressed, press];
    if (pressed.length === ASKED.length) void tell(pressed);
  }

  async function tell(presses: readonly Pressed[]): Promise<void> {
    const layouts = await Promise.all(Array.from(ours, (id) => loadLayout(id)));
    const known = layoutOf(presses, layouts);
    pressed = undefined;
    found = known
      ? m.settings_layout_found({ name: titleOf(known) })
      : m.settings_layout_unknown();
    if (known) app.set("layout", known.id);
    else all = true;
  }

  /** The button goes away: the focus goes to the answers. */
  async function showAll(): Promise<void> {
    all = true;
    await tick();
    keyboards?.querySelector<HTMLElement>("input:checked")?.focus();
  }

  function choose(id: string): void {
    found = "";
    app.set("layout", id);
  }
</script>

<svelte:window {onkeydown} />

<div>
  <Choice
    label={m.settings_language()}
    help={m.settings_language_help()}
    options={TYPED}
    value={settings.language}
    onchoose={keep("language")}
  />
  <p class="place" aria-live="polite">{here}</p>
</div>
<div class="with">
  <div class="stack">
    <div class:few={!all} bind:this={keyboards}>
      <Choice label={m.settings_layout()} {options} value={settings.layout} onchoose={choose} />
      <p class="more">
        <span class="keys">
          <TextButton
            label={pressed ? m.settings_layout_stop() : m.settings_layout_find()}
            onpress={pressed ? () => (pressed = undefined) : find}
          />
        </span>
        {#if !all}<TextButton label={m.settings_layout_all()} onpress={() => void showAll()} />{/if}
      </p>
    </div>
    <Choice label={m.settings_digits()} options={DIGITS} value={settings.digits} onchoose={keep("digits")} />
  </div>
  <div class="drawn">
    <p class="told" role="status">{told}</p>
    {#if layout}
      <Board {layout} {struck} asked={pressed && ASKED[pressed.length]} digits={settings.digits} />
    {/if}
  </div>
</div>
<div class="with">
  <div class="codes">
    <Choice label={m.settings_code()} options={codes} value={settings.code} onchoose={keep("code")} />
  </div>
  <Code language={settings.code} />
</div>

<style>
  .place,
  .told {
    font-size: 1.5rem;
    font-weight: 700;
    line-height: 1.2;
  }

  .place {
    margin-top: 1rem;
  }

  .told {
    min-height: 1.35em;
  }

  .more {
    display: flex;
    flex-wrap: wrap;
    gap: 0 2rem;
    margin-top: 0.75rem;
  }

  /* The four of a computer stand two by two: nobody stays alone on a row. */
  .few {
    max-width: 30rem;
  }

  .drawn {
    display: grid;
    gap: 1.25rem;
  }

  /* It is there before it says something, or nobody would hear it. */
  .told:empty {
    position: absolute;
  }

  /* The drawing is what is worth looking at. */
  @media (min-width: 72rem) {
    /* The keys begin beside the answers, and stay there when something is said above them. */
    .drawn {
      padding-top: 2.5rem;
    }

    .told:empty {
      position: static;
    }
  }

  .codes {
    --widest: 9rem;
  }

  /* Three by three. */
  @media (min-width: 72rem) {
    .codes {
      --widest: 12rem;
    }
  }

  /* There are no keys to press on a phone. */
  @media (pointer: coarse) and (hover: none) {
    .keys {
      display: none;
    }
  }
</style>
