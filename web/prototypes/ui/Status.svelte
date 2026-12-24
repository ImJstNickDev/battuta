<script lang="ts">
  import { LETTERS } from "../data/course";
  import { GOAL, type Progress } from "../data/progress.svelte";
  import Letters from "./Letters.svelte";

  interface Props {
    progress: Progress;
    /** What the last stop has just added. */
    gained?: { readonly points: number; readonly from: number; readonly grown: boolean };
  }

  const { progress, gained }: Props = $props();

  const DAYS = ["lun", "mar", "mer", "gio", "ven", "sab", "dom"];
  const whole = new Intl.NumberFormat("it-IT", { useGrouping: "always" });

  const { level, days, today } = $derived(progress);
  /** The days done, today, and the ones that are still missing. */
  const places = $derived.by(() => {
    const seen = days.includes(today) ? days : [...days, today];
    return Array.from({ length: Math.max(GOAL, seen.length) }, (_, index) => {
      const day = seen[index];
      if (day === undefined) return { name: "", state: "later" };
      return { name: day === today ? "oggi" : (DAYS[day] ?? ""), state: days.includes(day) ? "done" : "now" };
    });
  });

  const met = $derived([...LETTERS].filter((letter) => progress.met.has(letter)).length);
</script>

<footer>
  <section>
    <h3>{days.length >= GOAL ? "Settimana completa" : `${days.length} ${days.length === 1 ? "giorno" : "giorni"} su ${GOAL} questa settimana`}</h3>
    <ol>
      {#each places as { name, state }, index (index)}
        <li class={state} class:fresh={gained && name === "oggi"}>
          <span>{name}</span><span class="unseen">{state === "done" ? "fatto" : state === "now" ? "da fare" : "un giorno a scelta"}</span>
        </li>
      {/each}
    </ol>
  </section>

  <section class="level">
    <h3>
      Livello {level.number}, {level.name}
      {#if gained}<span class="points">+{whole.format(gained.points)} punti</span>{/if}
    </h3>
    <div class="bar">
      {#if gained}<i class="gained" style:transform="translateX({100 * level.share - 100}%)"></i>{/if}
      <i style:transform="translateX({100 * (gained ? (gained.grown ? 0 : gained.from) : level.share) - 100}%)"></i>
    </div>
    <p>Ancora {whole.format(level.missing)} punti al livello {level.number + 1}</p>
  </section>

  <section class="letters">
    <h3>{met} lettere su {LETTERS.size}</h3>
    <Letters all={LETTERS} known={progress.met} fresh={progress.learning} />
  </section>
</footer>

<style>
  footer {
    display: grid;
    grid-template-columns: auto minmax(0, 27rem) auto;
    gap: 1rem 3rem;
    justify-content: space-between;
    padding: calc(22 * var(--d)) var(--margin) calc(22 * var(--d));
    font-size: max(1rem, calc(19 * var(--d)));
  }

  h3 {
    display: flex;
    justify-content: space-between;
    margin-bottom: calc(12 * var(--d));
    font-size: max(1.0625rem, calc(23 * var(--d)));
    font-weight: 700;
    line-height: 1.2;
  }

  ol {
    display: flex;
    gap: 6px;
    padding-left: calc(8 * var(--d));
  }

  li {
    display: grid;
    place-content: center;
    width: max(3.5rem, calc(66 * var(--d)));
    height: max(2rem, calc(38 * var(--d)));
    background: var(--later);
    font-weight: 700;
    transform: skewX(var(--lean));
  }

  li span:first-child {
    transform: skewX(calc(-1 * var(--lean)));
  }

  li.done {
    background: var(--done);
    color: var(--on-done);
  }

  li.now {
    background: var(--strike);
    color: var(--on-strike);
  }

  li.fresh {
    background: var(--you);
    color: var(--on-you);
  }

  .level {
    min-width: 0;
  }

  .bar {
    --thick: max(2rem, calc(38 * var(--d)));

    display: grid;
    margin: 0 calc(8 * var(--d));
  }

  .bar i {
    grid-area: 1 / 1;
  }

  .level .bar .gained {
    background: var(--you);
  }

  .level p {
    margin-top: calc(8 * var(--d));
  }

  .points {
    color: var(--you);
  }

  @media (max-width: 1000px) {
    footer {
      grid-template-columns: auto minmax(0, 1fr);
    }

    .letters {
      display: none;
    }
  }

  @media (max-width: 640px) {
    footer {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
