<script lang="ts">
  import { levelName } from "../../app/levels";
  import { inFigures } from "../../app/numbers";
  import type { Level } from "../../game/types";
  import { pop } from "../../look/stairs";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";

  interface Props {
    /** Before and after the points of the last text. */
    before: Level;
    after: Level;
    /** The ball brings the points, then they fill the bar: a new level comes when it is full. */
    landed: boolean;
    filled: boolean;
  }

  const { before, after, landed, filled }: Props = $props();

  const grown = $derived(after.number > before.number);
  const now = $derived((grown ? filled : landed) ? after : before);
  const gained = $derived(landed && grown && !filled ? 1 : now.share);
  const here = $derived.by(() => {
    const { number: level, name } = now;
    return level > before.number && name === before.name
      ? m.lesson_level_up({ level })
      : m.lesson_level({ level, name: levelName(name, app.settings.form) });
  });
  const left = $derived(
    now.missing > 0
      ? m.lesson_level_left({ count: now.missing, points: inFigures(now.missing), next: now.number + 1 })
      : m.lesson_level_last(),
  );
</script>

<footer>
  <p class="here" {@attach (words) => pop(words, now.number - before.number)}>{here}</p>
  <p>{left}</p>
  <div class="bar" class:filling={landed && !filled} aria-hidden="true">
    <i class="gained" style:transform="translateX({100 * gained - 100}%)"></i>
    <i style:transform="translateX({100 * (now.number > before.number ? 0 : before.share) - 100}%)"></i>
  </div>
</footer>

<style>
  footer {
    display: flex;
    flex-wrap: wrap;
    gap: calc(10 * var(--d)) 2rem;
    justify-content: space-between;
    align-items: baseline;
    padding: calc(24 * var(--d)) var(--margin) calc(28 * var(--d));
    font-size: max(1.0625rem, calc(22 * var(--d)));
  }

  .here {
    transform-origin: 0 100%;
    font-weight: 700;
  }

  .bar {
    --thick: max(1.75rem, calc(36 * var(--d)));

    display: grid;
    flex: 0 0 calc(100% - var(--thick) * 5 / 12);
    /* It leans by its thickness, and its corners stand at the margins. */
    margin: 0 calc(var(--thick) * 5 / 24);
  }

  .bar i {
    grid-area: 1 / 1;
  }

  .bar .gained {
    background: var(--you);
  }

  /* As long as a jump of the ball. */
  .filling .gained {
    transition: transform 360ms ease-out;
  }

  @media (prefers-reduced-motion: reduce) {
    .filling .gained {
      transition: none;
    }
  }
</style>
