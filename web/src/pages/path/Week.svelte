<script lang="ts">
  import { addDays } from "../../game/calendar";
  import { pausedYesterday } from "../../game/streak";
  import type { DayState, Streak } from "../../game/types";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import { keyboard } from "../../look/keyboard.svelte";
  import { repairOf, weekday } from "./items";

  const { streak }: { streak: Streak } = $props();

  const first = $derived(app.runs.reduce((day, run) => (run.day < day ? run.day : day), app.today));
  /** Seven days. Nobody has missed those before the first one: then the week begins there. */
  const week = $derived.by(() => {
    const since = streak.week.filter(({ day }) => day >= first);
    const last = since.at(-1)?.day ?? app.today;
    const later = Array.from({ length: 7 - since.length }, (_, after) => ({
      day: addDays(last, after + 1),
      state: "later" as const,
    }));
    return [...since, ...later];
  });

  const TOLD: Record<DayState, (day: { day: string }) => string> = {
    done: m.path_day_done,
    paused: m.path_day_paused,
    repaired: m.path_day_repaired,
    missed: m.path_day_missed,
    today: () => m.path_day_today(),
    later: m.path_day_later,
  };

  const repair = $derived(keyboard.here ? repairOf(streak) : undefined);
  const now = $derived(week.findLastIndex(({ state }) => state !== "later"));
</script>

<!-- With a wrong clock nobody knows which day is today. -->
{#if !app.ahead}
<p class="days">
  <!-- How many they are is in the header. After some days away nobody has to read a zero. -->
  {#if streak.days === 0 && streak.longest > 1}<span>{m.path_streak_longest({ days: streak.longest })}</span>{/if}
  <!-- The days are steps too. One that was missed is not there. -->
  <span class="week" role="list">
    {#each week as { day, state }, index (day)}
      <span class="day {state}" role="listitem" aria-current={index === now ? "date" : undefined}>
        <b aria-hidden="true">{index === now ? m.path_today() : state === "paused" ? m.path_paused() : weekday(day)}</b>
        <span class="unseen">{TOLD[state]({ day: weekday(day, 0, "long") })}</span>
      </span>
    {/each}
  </span>
  <!-- Whoever let them go can think again, until midnight. -->
  {#if repair}<TextButton label={m.path_repair_still({ days: repair.days })} href="/type/repair:{repair.day}" />
  {:else if pausedYesterday(app.runs, streak, app.today)}<span>{m.path_paused_yesterday({ pauses: streak.pauses })}</span>
  {:else if streak.pauses > 0}<span>{m.path_pauses({ pauses: streak.pauses })}</span>{/if}
</p>
{/if}

<style>
  .days {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem 1em;
    align-items: center;
    max-width: max(46rem, calc(780 * var(--d)));
  }

  .week {
    display: flex;
    gap: 4px;
    /* The corner that leans out. */
    margin-left: 0.25rem;
    font-size: max(0.9375rem, calc(18 * var(--d)));
    line-height: 1;
  }

  .day {
    display: grid;
    place-content: center;
    width: 3.6em;
    height: 1.625em;
    background: var(--done);
    color: var(--on-done);
    transform: skewX(var(--lean));
  }

  b {
    transform: skewX(calc(-1 * var(--lean)));
  }

  /* The longest word, in every language. */
  .paused {
    letter-spacing: -0.03em;
  }

  .later {
    background: var(--later);
    color: inherit;
  }

  .today {
    background: var(--strike);
    color: var(--on-strike);
  }

  .missed {
    background: none;
    color: inherit;
  }

  /* No white there. */
  @media (forced-colors: active) {
    .today {
      outline: 2px solid;
      outline-offset: -2px;
    }
  }

  @media (max-width: 480px) {
    .week {
      gap: 3px;
      font-size: 0.875rem;
    }

    .day {
      width: calc((100vw - 2 * var(--margin) - 2rem) / 7);
    }
  }
</style>
