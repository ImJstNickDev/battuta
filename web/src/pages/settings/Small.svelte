<script lang="ts">
  import type { Layout } from "../../learn/types";
  import Disc from "../../look/Disc.svelte";
  import Hands from "../../look/Hands.svelte";
  import type { Settings } from "../../model";
  import { m } from "../../paraglide/messages";
  import { byItself } from "./byItself.svelte";

  interface Props {
    layout: Layout;
    help: Settings["hands"];
    size: number;
  }

  const { layout, help, size }: Props = $props();

  const letters = Array.from(m.settings_small_text());
  /** The last letter struck is the one that nobody knew yet. The next is not, and waits. */
  const end = m.settings_small_struck().length;
  const known = new Set("abcdefghijklmnopqrstuvwxyz ");

  const typed = byItself(
    () => end,
    (index) => (index === end - 1 ? 1200 : 420),
    () => help,
  );
  const at = $derived(typed.count);
  const wanted = $derived(help === "always" || at === end - 1 ? letters[at] : undefined);

  const words = $derived({
    space: m.hands_space(),
    shift: m.hands_shift(),
    altGr: m.hands_alt_gr({ system: layout.system }),
    enter: m.hands_enter(),
    backspace: m.hands_backspace(),
    tab: m.hands_tab(),
  });
</script>

<!-- A lesson that types itself, with these letters and these hands. -->
<div class="small" aria-hidden="true" {@attach typed.seen}>
  <div class="line" style:--size={size}>
    <p><b>{letters.slice(0, at).join("")}</b><u>{letters[at]}<i><Disc /></i></u>{letters.slice(at + 1).join("")}</p>
  </div>
  <div class="hands">{#if help !== "never"}<Hands {layout} {known} {wanted} {words} />{/if}</div>
</div>

<style>
  .small {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    /* It stays in sight, whichever answer changes. */
    position: sticky;
    top: 1rem;
  }

  /* Beside all the questions about a lesson. */
  @media (min-width: 72rem) {
    .small {
      grid-row: span 2;
    }
  }

  /* As in a lesson: the same size, and the white line goes to the edge of the window. */
  .line {
    --type: clamp(1.75rem, min(54 * var(--d) * var(--size), (100vw - 2 * var(--margin)) / 8.5), calc(4.5rem * var(--size)));

    display: grid;
    /* The largest letters fit, so nothing below them moves. */
    min-height: calc(3.1 * clamp(1.75rem, min(92 * var(--d), (100vw - 2 * var(--margin)) / 8.5), 7.65rem));
    margin-right: calc(-1 * var(--margin));
    align-items: end;
    /* The ball may stand out, not what goes past the window. */
    overflow-x: clip;
    font-family: var(--face);
    font-size: var(--type);
    font-weight: 500;
  }

  p {
    position: relative;
    z-index: 0;
    color: var(--on-strike);
    line-height: 1.9;
    white-space: pre;
  }

  /* The band leans where it begins, and the letters on it do not. */
  p::before,
  b::before {
    position: absolute;
    z-index: -1;
    inset: 0;
    background: var(--strike);
    content: "";
    clip-path: polygon(0 0, 100% 0, 100% 100%, calc(1.9em * 5 / 12) 100%);
  }

  b {
    position: relative;
    display: inline-block;
    padding-left: 1.1em;
    color: var(--on-done);
    font-weight: inherit;
  }

  b::before {
    background: var(--done);
  }

  u {
    position: relative;
    color: var(--you-on-strike);
    text-decoration: none;
  }

  i {
    position: absolute;
    bottom: 1.42em;
    left: calc(50% - 0.45em);
    width: 0.9em;
    height: 0.9em;
  }

  .hands {
    position: relative;
    height: 20rem;
    overflow: clip;
  }

  /* The drawing hides under 39rem: its letters would be too small. */
  @media (min-width: 72rem) {
    .hands {
      margin-left: min(0rem, 100% - 39.5rem);
    }
  }

  @media (max-width: 43.5rem) {
    .hands {
      display: none;
    }
  }
</style>
