<script lang="ts">
  import type { Snippet } from "svelte";
  import Ball from "../Ball.svelte";
  import type { Piece } from "./pieces";

  interface Props {
    pieces: readonly Piece[];
    /** One design pixel. */
    d: number;
    /** Who jumps, when it is not the ball: as tall as it is drawn, it stands where the ball would. */
    self?: Snippet | undefined;
  }

  const { pieces, d, self }: Props = $props();

  /** Every box has one size, and only its transform changes: nothing is laid out again. */
  const move = ({ x, y, w, h, turn = 0, lean = 0 }: Piece) =>
    `translate(${(x * d).toFixed(1)}px,${(y * d).toFixed(1)}px)rotate(${turn.toFixed(1)}deg)skewX(${lean.toFixed(1)}deg)scale(${((w * d) / 100).toFixed(3)},${((h * d) / 100).toFixed(3)})`;
</script>

<div class="pieces" aria-hidden="true">
  {#each pieces as piece, index (index)}
    {#if piece.shape !== "ball"}
      <i
        class:front={piece.front}
        class:text={piece.text}
        style:transform={move(piece)}
        style:opacity={piece.fade ?? 1}
        style:clip-path={piece.shape}
        style:background={piece.text ? undefined : piece.fill}
        style:color={piece.text ? piece.fill : undefined}>{piece.text}</i
      >
    {:else}
      <b
        style:transform="translate({(piece.x * d).toFixed(1)}px,{((piece.y + piece.h / 2) * d).toFixed(1)}px)"
        style:opacity={piece.fade ?? 1}>{#if self}{@render self()}{:else}<Ball x={0} y={0} />{/if}</b
      >
    {/if}
  {/each}
</div>

<style>
  .pieces {
    --snow: var(--strike);

    position: absolute;
    bottom: 0;
    left: 0;
    width: 0;
    height: 0;
    pointer-events: none;
  }

  i {
    position: absolute;
    z-index: 1;
    top: -50px;
    left: -50px;
    width: 100px;
    height: 100px;
  }

  .front {
    z-index: 3;
  }

  .text {
    display: grid;
    place-content: center;
    font-size: 100px;
    font-style: normal;
    font-weight: 800;
    line-height: 1;
    white-space: pre;
  }

  b {
    position: absolute;
    z-index: 1;
  }

  b > :global(svg) {
    position: absolute;
    bottom: 0;
    translate: -50% 0;
  }

  /* White is not there any more: what is white has to be seen all the same. */
  @media (forced-colors: active) {
    .pieces {
      --snow: var(--later);
    }
  }
</style>
