<script lang="ts" module>
  import type { Party } from "./parties/party";

  const PARTIES = import.meta.glob<Party>(["./parties/*.ts", "!./parties/party.ts"], {
    import: "default",
  });
</script>

<script lang="ts">
  import Ball from "./Ball.svelte";
  import Pieces from "./scene/Pieces.svelte";
  import { calm, play } from "./stairs";
  import { worn } from "./worn.svelte";

  interface Props {
    /** Where the ball lands: the middle of a flat place, 470 design pixels wide and with 430 above it. */
    x: number;
    y: number;
    /** One design pixel. */
    d: number;
    /** The ball has landed. Until then nothing is drawn, but what is needed is on its way. */
    begun: boolean;
    points: number;
    unit: string;
    /** What was typed last. */
    line: string;
    /** Another look than the one that is worn. */
    look?: string;
    /** Only the picture that says what it is, as for whoever wants nothing to move. */
    still?: boolean;
  }

  const { x, y, d, begun, points, unit, line, look = worn.party, still = false }: Props = $props();

  let party = $state.raw<Party>();
  const quiet = $derived(still || calm());
  let now = $state(0);
  let stop = () => {};

  $effect(() => {
    party = undefined;
    void PARTIES[`./parties/${look.replace("party.", "")}.ts`]?.().then((found) => (party = found));
  });
  $effect(() => {
    if (!begun || !party || quiet) return;
    now = 0;
    stop = play(party.time, (share) => (now = share));
    return stop;
  });

  /** Whoever presses a key wants to go on. */
  function onkeydown(): void {
    if (!begun) return;
    stop();
    now = 1;
  }

  const moment = $derived(quiet ? (party?.best ?? 1) : now);
  const pose = $derived(party?.ball?.(moment) ?? {});
</script>

<svelte:window {onkeydown} />

<!-- After a stop with three stars. It stands behind the step on which the ball lands: put it before. -->
{#if begun}
  <div class="party" style:transform="translate({x}px, {y}px)" style:--d="{d}px">
    {#if party}<Pieces pieces={party.draw(moment, line)} {d} />{/if}
    <Ball x={(pose.x ?? 0) * d} y={(pose.y ?? 0) * d} {points} {unit} grown={!party || moment >= party.grown} />
  </div>
{/if}

<style>
  .party {
    position: absolute;
    bottom: 0;
    left: 0;
    width: 0;
    height: 0;
    isolation: isolate;
  }
</style>
