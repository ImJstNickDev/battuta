<script lang="ts">
  import { untrack } from "svelte";
  import { characters } from "../../engine/typing";
  import { m } from "../../paraglide/messages";
  import Count from "./Count.svelte";
  import { spelled } from "./say";
  import Typing, { type Rules, type TypingProps } from "./Typing.svelte";

  const { lines, onfinish, ...rest }: TypingProps = $props();

  /** A word stays for a moment, and longer when it is longer. */
  const stays = (word: string) => 900 + 220 * word.length;
  /** Whoever has forgotten it sees it again. */
  const FORGOTTEN = 6000;

  /** One word a row, longer and longer. */
  const words = untrack(() =>
    lines.flatMap((line) => line.split(" ")).toSorted((a, b) => a.length - b.length),
  );
  let from = 0;
  const starts = words.map((word) => (from += characters(word).length + 1) - characters(word).length - 1);

  let at = $state(0);
  let shown = $state(true);
  let remembered = $state(0);
  /** Nothing went wrong in this word, and nobody had to see it twice. */
  let clean = true;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function show(first: boolean): void {
    shown = true;
    clean = first;
    clearTimeout(timer);
    // The first word of all waits for whoever is still reading what to do.
    const more = at === 0 && first ? 1500 : 0;
    timer = setTimeout(hide, more + stays(words[at] ?? ""));
  }

  function hide(): void {
    shown = false;
    clearTimeout(timer);
    timer = setTimeout(() => show(false), FORGOTTEN);
  }

  const rules: Rules = {
    open() {
      show(true);
      return () => clearTimeout(timer);
    },
    press(did, position) {
      if (did !== "right") clean = false;
      const start = starts[at + 1] ?? Number.POSITIVE_INFINITY;
      const over = position >= start - 1;
      if (over && position < start) {
        // The word is whole, and only the space is missing.
        hide();
        return;
      }
      if (position < start) {
        hide();
        return;
      }
      if (clean) remembered += 1;
      at += 1;
      show(true);
    },
    run(going) {
      if (!going) clearTimeout(timer);
      else if (shown) show(clean);
      else hide();
    },
  };
</script>

<Typing
  {...rest}
  lines={words}
  {rules}
  memory
  veiled={!shown}
  told={shown ? `${spelled(words[at] ?? "")}.` : ""}
  onfinish={(written) => {
    clearTimeout(timer);
    // The last word has no space after it.
    onfinish({ ...written, words: { taken: remembered + Number(clean), all: words.length } });
  }}
>
  {#snippet counter()}
    <Count value={remembered} /><span>{m.lesson_remembered({ count: remembered })}</span>
  {/snippet}
</Typing>
