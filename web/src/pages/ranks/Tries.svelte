<script lang="ts">
  import params from "../../../../shared/params.json";
  import Upright from "../../look/Upright.svelte";
  import { type Exam, figureOf } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { inWords } from "./speeds";

  interface Props {
    /** The tests that still count, and whether each was fast enough. */
    exams: readonly Exam[];
    tries: readonly boolean[];
  }

  const { exams, tries }: Props = $props();
  const { unit } = $derived(app.settings);
</script>

<!-- Three steps on the way up: ink is a test that was fast enough, an empty one is still to do. -->
<ul aria-label={m.ranks_tries()}>
  {#each { length: params.exam.window } as _, index (index)}
    {@const speed = exams[index]?.speed}
    <li class:won={tries[index]} class:lost={tries[index] === false}>
      {#if speed === undefined}<span class="unseen">{m.ranks_try_open()}</span>
      {:else}
        <b aria-hidden="true"><Upright text={String(figureOf(speed, unit))} /></b>
        <span class="unseen">{(tries[index] ? m.ranks_try_won : m.ranks_try_lost)({ speed: inWords(speed, unit) })}</span>
      {/if}
    </li>
  {/each}
</ul>

<style>
  ul {
    display: flex;
    gap: 5px;
    align-self: center;
    padding-left: calc(62 * var(--d));
  }

  li {
    display: grid;
    place-content: center;
    width: max(3.75rem, calc(86 * var(--d)));
    height: max(2.25rem, calc(46 * var(--d)));
    background: light-dark(var(--later), color-mix(in oklab, var(--strike), var(--later) 35%));
    font-size: max(1.25rem, calc(28 * var(--d)));
    font-weight: 800;
    line-height: 1;
  }

  @media (forced-colors: active) {
    li {
      background: var(--later);
    }
  }

  /* White is white in both themes, and ink on it too. */
  .won {
    background: var(--on-strike);
    color: var(--strike);
  }
</style>
