<script lang="ts">
  import params from "../../../../shared/params.json";
  import { go } from "../../app/router.svelte";
  import type { Streak } from "../../game/types";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import Stairs from "../../look/Stairs.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import { hands } from "./hands.svelte";
  import { lasting, weekday } from "./items";

  interface Props {
    repair: NonNullable<Streak["repair"]>;
    ondrop: () => void;
  }

  const { repair, ondrop }: Props = $props();

  const time = lasting(params.streak.repairMinutes);
  /** The days that are still there, at most three, then the one that is missing, today and tomorrow. */
  const days = $derived(Math.min(3, repair.days));
</script>

<main class="battuta pink page">
  <div class="told">
    <h1>{m.path_repair({ days: repair.days })}</h1>
    <p>{m.path_repair_more({ days: repair.days })}</p>
    <TextButton label={m.path_repair_drop({ days: repair.days })} onpress={ondrop} />
  </div>
  <div class="view">
    <Stairs count={days + 3} here={days + 1} behindFirst={repair.days > days} need={300}>
      {#snippet step(index, state)}
        {#if state === "now"}
          <div class="strike">
            <h2 style:--letters={time.length}><Upright text={time} /></h2>
            <p><Upright text={m.path_repair_task()} /></p>
            <span></span>
            {#if hands.typing}
              <SpaceBar label={m.path_repair_go({ days: repair.days })} onpress={() => go(`/type/repair:${repair.day}`)} />
            {:else}<p><Upright text={m.path_touch()} /></p>{/if}
          </div>
        {:else}
          <p class="day" class:hole={index === days}>
            <Upright text={index > days ? m.path_tomorrow() : index === days ? m.path_yesterday() : weekday(repair.day, index - days)} />
          </p>
        {/if}
      {/snippet}
    </Stairs>
  </div>
</main>

<style>
  .page {
    display: grid;
    grid-template-rows: auto minmax(26rem, 1fr);
    grid-template-columns: minmax(0, 1fr);
    min-height: var(--height);
  }

  .told {
    z-index: 1;
    display: grid;
    gap: calc(14 * var(--d));
    justify-items: start;
    max-width: 24em;
    margin: calc(64 * var(--d)) var(--margin) 0;
    font-size: max(1.125rem, calc(26 * var(--d)));
  }

  /* The space bar has to be in sight. */
  @media (max-height: 700px) {
    .page {
      grid-template-rows: auto minmax(22rem, 1fr);
    }

    .told {
      margin-top: calc(24 * var(--d));
    }
  }

  h1 {
    max-width: 13em;
    text-wrap: balance;
    font-size: max(2.25rem, calc(68 * var(--d)));
  }

  .view {
    display: grid;
    overflow: clip;
    overflow-clip-margin: 4.5rem;
    min-width: 0;
  }

  .strike {
    grid-template-rows: auto auto minmax(0, 1fr) auto;
  }

  .day {
    position: absolute;
    inset: 0;
    padding: calc(14 * var(--d)) 0 0 max(0.75rem, calc(18 * var(--d)));
    font-size: max(1.125rem, calc(26 * var(--d)));
    font-weight: 700;
  }

  /* The day that is missing is not a step: one looks through it. */
  .hole {
    inset: 0 -1px;
    background: var(--ground);
    color: var(--ink);
  }
</style>
