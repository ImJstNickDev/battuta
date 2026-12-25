<script lang="ts">
  import { levelName } from "../../app/levels";
  import { inFigures } from "../../app/numbers";
  import type { Level } from "../../game/types";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";

  /** Before and after the points of the last text. */
  const { before, after }: { before: Level; after: Level } = $props();

  const grown = $derived(after.number > before.number);
  const here = $derived.by(() => {
    const { number: level, name } = after;
    return grown && name === before.name
      ? m.lesson_level_up({ level })
      : m.lesson_level({ level, name: levelName(name, app.settings.form) });
  });
  const left = $derived(
    after.missing > 0
      ? m.lesson_level_left({ count: after.missing, points: inFigures(after.missing), next: after.number + 1 })
      : m.lesson_level_last(),
  );
</script>

<footer>
  <p class="here">{here}</p>
  <p>{left}</p>
  <div class="bar" aria-hidden="true">
    <i class="gained" style:transform="translateX({100 * after.share - 100}%)"></i>
    <i style:transform="translateX({100 * (grown ? 0 : before.share) - 100}%)"></i>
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
    font-weight: 700;
  }

  .bar {
    --thick: max(1.75rem, calc(36 * var(--d)));

    display: grid;
    flex: 1 0 100%;
    margin: 0 calc(8 * var(--d));
  }

  .bar i {
    grid-area: 1 / 1;
  }

  .bar .gained {
    background: var(--you);
  }
</style>
