<script lang="ts">
  import type { Layout } from "../../learn/types";
  import { afresh } from "../../look/aloud";
  import TextButton from "../../look/TextButton.svelte";
  import { m } from "../../paraglide/messages";
  import Climb, { type Step } from "./Climb.svelte";
  import { ASKED, isAsked, layoutOf, type Pressed, writtenOn } from "./keyboard";
  import { inWords, titleOf } from "./words";

  interface Props {
    /** The keyboards that this computer may have, the guess first. */
    layouts: readonly Layout[];
    /** What the browser says, where it says it: then nobody has to press the three keys. */
    recognised: Layout | undefined;
    onfound: (layout: Layout) => void;
    /** The keys have something else written on them. */
    ondifferent: (written: readonly string[], layout: Layout) => void;
    /** None of ours types those keys. */
    onunknown: (written: readonly string[]) => void;
    onlist: () => void;
    onback: () => void;
  }

  const { layouts, recognised, onfound, ondifferent, onunknown, onlist, onback }: Props = $props();

  // svelte-ignore state_referenced_locally -- another one comes with another question
  let said = $state.raw(recognised);
  let pressed = $state.raw<readonly Pressed[]>([]);
  let note = $state("");

  const found = $derived(
    said ?? (pressed.length === ASKED.length ? layoutOf(pressed, layouts) : undefined),
  );
  const written = $derived(said ? namesOn(said) : pressed.map(nameOf));

  /** The steps are the keys of the keyboard: the ball goes from the L to the ones after it. */
  const steps = $derived<Step[]>([
    // "Enter" is too long for the large letters.
    ...["K", "L", ...written].map((name) => ({ name, key: name.length === 1 })),
    ...ASKED.slice(written.length).map(() => ({ name: "" })),
    { name: m.start_step_keyboard() },
    { name: m.start_step_how() },
  ]);
  const title = $derived(
    found
      ? m.start_same({ keys: inWords(written) })
      : [m.start_key_first(), m.start_key_second(), m.start_key_third()][written.length],
  );

  function namesOn(layout: Layout): string[] {
    return ASKED.map((_, index) => writtenOn(layout, index) ?? m.hands_enter());
  }

  function nameOf({ code, key }: Pressed, index: number): string {
    if (code === "Enter") return m.hands_enter();
    if (key !== "Dead") return key.toLowerCase();
    // The mark waits for a letter: only the keyboard knows which one it is.
    const dead = layouts.find(({ keys }) => typeof keys[code]?.[0] === "object");
    return (dead && writtenOn(dead, index)) ?? "´";
  }

  function onkeydown(event: KeyboardEvent): void {
    const { code, key, target } = event;
    if (found || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (/^(?:Shift|Control|Alt|AltGraph|Meta|CapsLock|Tab|Escape|F\d+)$/u.test(key)) return;
    const press = { code, key };
    if (!isAsked(press, pressed.length)) {
      // There the key presses what has the focus.
      if (target instanceof Element && target.closest("button, a")) return;
      event.preventDefault();
      const before = ["L", ...written].at(-1) ?? "";
      const wrong =
        key.length === 1 && key !== " "
          ? m.start_key_wrong({ key: key.toUpperCase(), before })
          : m.start_key_other({ before });
      note = afresh(wrong, note);
      return;
    }
    event.preventDefault();
    note = "";
    pressed = [...pressed, press];
    if (pressed.length === ASKED.length && !layoutOf(pressed, layouts)) onunknown(written);
  }
</script>

<svelte:window {onkeydown} />

<Climb
  title={title ?? ""}
  lead={said ? m.start_list_more() : found ? "" : m.start_key_more()}
  {note}
  {steps}
  here={2 + written.length}
  answer={found ? titleOf(found) : m.start_key_here()}
  label={found ? m.start_yes() : ""}
  onpress={() => found && onfound(found)}
>
  {#if found}
    <TextButton
      label={m.start_same_no()}
      onpress={() => {
        if (said) said = undefined;
        else ondifferent(written, found);
      }}
    />
  {:else}
    <TextButton label={m.start_key_lost()} onpress={onlist} />
  {/if}
  {#if pressed.length === 0}<TextButton label={m.start_line_back()} onpress={onback} />{/if}
</Climb>
