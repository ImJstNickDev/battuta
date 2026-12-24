<script lang="ts">
  import type { Level } from "../data/ranks";

  interface Props {
    /** Before and after the points of the last stop. */
    before: Level;
    after: Level;
  }

  const { before, after }: Props = $props();

  const whole = new Intl.NumberFormat("it-IT", { useGrouping: "always" });
  const grown = $derived(after.number > before.number);
  const here = $derived.by(() => {
    if (after.number === 0) return after.name;
    if (!grown) return `Livello ${after.number}, ${after.name}`;
    return after.name === before.name ? `Livello ${after.number} raggiunto!` : `Livello ${after.number}: adesso sei ${after.name}!`;
  });
  const left = $derived(after.missing === 1 ? "Ancora un punto" : `Ancora ${whole.format(after.missing)} punti`);
</script>

<footer>
  <p class="here">{here}</p>
  <p>{left} al livello {after.number + 1}{after.opens ? `: diventi ${after.opens}` : ""}</p>
  <div class="bar">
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
