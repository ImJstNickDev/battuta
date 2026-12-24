<script lang="ts">
  import { LETTERS } from "../data/course";
  import { GOAL, type Progress } from "../data/progress.svelte";
  import Letters from "./Letters.svelte";

  const { progress }: { progress: Progress } = $props();

  const DAYS = ["lun", "mar", "mer", "gio", "ven", "sab", "dom"];

  const { days, today } = $derived(progress);
  /** The days done, today, and the ones that are still missing. */
  const places = $derived.by(() => {
    const seen = days.includes(today) ? days : [...days, today];
    return Array.from({ length: Math.max(GOAL, seen.length) }, (_, index) => {
      const day = seen[index];
      if (day === undefined) return { name: "", state: "later" };
      return { name: day === today ? "oggi" : (DAYS[day] ?? ""), state: days.includes(day) ? "done" : "now" };
    });
  });
</script>

<footer>
  <section>
    <h3>{days.length >= GOAL ? "Settimana completa" : `${days.length} ${days.length === 1 ? "giorno" : "giorni"} su ${GOAL} questa settimana`}</h3>
    <ol>
      {#each places as { name, state }, index (index)}
        <li class={state}>
          <span>{name}</span><span class="unseen">{state === "done" ? "fatto" : state === "now" ? "da fare" : "un giorno a scelta"}</span>
        </li>
      {/each}
    </ol>
  </section>

  <section class="letters">
    <h3>Le tue lettere</h3>
    <Letters all={LETTERS} known={progress.letters} now={progress.learning} />
  </section>
</footer>

<style>
  footer {
    display: flex;
    gap: 1rem 3rem;
    justify-content: space-between;
    padding: calc(22 * var(--d)) var(--margin);
    font-size: max(1rem, calc(19 * var(--d)));
  }

  h3 {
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

  @media (max-width: 700px) {
    .letters {
      display: none;
    }
  }
</style>
