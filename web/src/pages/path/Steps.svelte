<script lang="ts">
  import Stairs from "../../look/Stairs.svelte";
  import { behind, type ViewProps } from "./items";
  import PrizeName from "./Prize.svelte";
  import Sign from "./Sign.svelte";
  import Strike from "./Strike.svelte";

  const { row, from, tempo, entered, told = 0 }: ViewProps = $props();

  const { items, here, prize } = $derived(row);
  const aside = $derived(items.findIndex(({ extra }) => extra));
</script>

<Stairs
  count={items.length + 1}
  {here}
  {from}
  ball={here >= 0}
  behind={behind(items)}
  {tempo}
  {aside}
  behindFirst={entered}
  need={330}
  {told}
>
  {#snippet step(index, state, seen)}
    {@const item = items[index]}
    {#if !item}
      <PrizeName {prize} width={seen} height={320} size={44} enough={0.24 * seen} />
    {:else if state === "now"}
      <Strike {item} />
    {:else}
      <Sign {item} done={state === "done"} entry={here < 0 && index === 0} />
    {/if}
  {/snippet}
</Stairs>
