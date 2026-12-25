<script lang="ts">
  import Party from "./Party.svelte";
  import { staged } from "./stage";
  import type { Stage } from "./stairs";

  interface Props {
    /** Id of the shop, such as `party.fan`. */
    look: string;
    /** It happens once every time that this grows. Until then a still picture says how it ends. */
    turn?: number;
    /** Some words, for the look that needs them. */
    line: string;
  }

  const { look, turn = 0, line }: Props = $props();

  /** The drawing is made of design pixels, and fills its box. */
  const [WIDE, HIGH, GROUND] = [520, 490, 40];
  let stage = $state.raw<Stage>();
  const d = $derived(stage ? Math.min(stage.width / WIDE, stage.height / HIGH) : 1);
</script>

<!-- A celebration on a small step, to see one that is not worn yet. -->
<div class="show" style:--d="{d}px" {@attach staged((room) => (stage = room))}>
  {#if stage}
    {#key turn}
      <Party x={(WIDE / 2) * d} y={-GROUND * d} {d} begun still={turn === 0} points={0} unit="" {line} {look} />
    {/key}
    <i style:width="{(WIDE - 34) * d}px" style:height="{GROUND * d}px"></i>
  {/if}
</div>

<style>
  .show {
    position: relative;
    overflow: clip;
    width: 100%;
    height: 100%;
  }

  i {
    position: absolute;
    bottom: 0;
    left: calc(17 * var(--d));
    background: var(--done);
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }
</style>
