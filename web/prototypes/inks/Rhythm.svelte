<script lang="ts">
  import type { Line } from "../data/run";
  import { interval } from "../data/words";

  interface Props {
    line: Line;
    /** The time that fills the whole width. */
    seconds: number;
    pace: number;
  }

  const { line, seconds, pace }: Props = $props();

  let width = $state(0);
  const narrow = $derived(width < 640);
  const size = $derived(Math.max(22, width * 0.0255));
  /** Longer waits are cut, and the time is written instead. */
  const longest = $derived(Math.max(1200, 5 * pace));
  // On a phone a line goes over two rows: narrower letters could not be read.
  const scale = $derived((width * (narrow ? 1.85 : 1)) / (seconds * 1000));

  /** Letters by word, each word with the space that ends it. */
  const words = $derived.by(() => {
    const all = Array.from(line.text, (character, index) => {
      const time = index === 0 ? pace : (line.times[index] ?? pace);
      const slot = (Math.min(time, longest) * scale) / size;
      const glyph = Math.min(1, Math.max(0.25, slot));
      return {
        index,
        character,
        glyph,
        // What a letter cannot fill stays white, before it.
        white: Math.max(0, slot - glyph),
        cut: time > longest ? time : undefined,
      };
    });
    const starts = all.filter(({ index }) => index === 0 || all[index - 1]?.character === " ");
    return starts.map((start, order) => all.slice(start.index, starts[order + 1]?.index));
  });
</script>

<p
  class="line"
  class:narrow
  bind:clientWidth={width}
  style:font-size="{size}px"
  aria-label={line.text}
>
  {#each words as word, order (order)}
    <span class="word" aria-hidden="true">
      {#each word as { index, character, glyph, white, cut } (index)}
        <span
          class="letter"
          style:width="{glyph}em"
          style:margin-left="{white}em"
          style:font-stretch="{Math.round(glyph * 40) * 5}%"
          >{character}{#if cut !== undefined}<small>{interval(cut)}</small>{/if}</span
        >
      {/each}
    </span>
  {/each}
</p>

<style>
  .line,
  .word {
    display: flex;
  }

  .line {
    font-family: "Inconsolata Wide", monospace;
    font-kerning: none;
    font-weight: 500;
    line-height: 1.4;
  }

  .narrow {
    flex-wrap: wrap;
  }

  .word,
  .letter {
    flex: none;
  }

  .letter {
    position: relative;
    text-align: center;
    white-space: pre;
  }

  .narrow small {
    display: none;
  }

  small {
    position: absolute;
    right: 100%;
    bottom: 0.1em;
    padding-right: 0.25rem;
    font:
      0.8125rem/1 Asap,
      sans-serif;
  }
</style>
