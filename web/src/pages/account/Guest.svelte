<script lang="ts">
  import { onMount } from "svelte";
  import { inFigures } from "../../app/numbers";
  import Ask from "../../look/Ask.svelte";
  import { toTitle } from "../../look/focus";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import Climb, { inside } from "./Climb.svelte";
  import { door } from "./enter.svelte";

  let answered = $state(false);

  onMount(() => {
    // The field that had the focus is gone.
    toTitle();
    // Another tab may have opened the door, and nobody waits any more.
    return () => (door.waiting = undefined);
  });

  function answer(mine: boolean): void {
    answered = true;
    door.waiting?.answer(mine);
  }
</script>

<!-- What was typed here without an account comes along, unless it is not theirs. -->
{#if door.waiting}
  {@const { me, count } = door.waiting}
  {@const some = { count, runs: inFigures(count) }}
  {@const word = m.account_guest_some(some)}

  {#snippet told()}
    <div class="not">
      <Ask
        label={m.account_guest_not(some)}
        question={m.account_guest_ask(some)}
        more={m.account_guest_more(some)}
        yes={m.account_guest_yes()}
        onyes={() => answer(false)}
      />
    </div>
  {/snippet}

  <Climb
    title={m.account_guest(some)}
    name={m.account_guest(some)}
    lead={m.account_guest_lead(some)}
    {told}
    steps={[{ name: me.name }, ...inside()]}
    here={1}
    need={210}
    label={m.account_guest_keep(some)}
    busy={answered}
    onsubmit={() => answer(true)}
  >
    <h2 style:--letters={word.length}><Upright text={word} /></h2>
  </Climb>
{/if}

<style>
  .not {
    margin-top: calc(10 * var(--d));
    font-size: max(1.125rem, calc(23 * var(--d)));
  }
</style>
