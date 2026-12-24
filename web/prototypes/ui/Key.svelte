<script lang="ts">
  import { leaning } from "./shapes";

  interface Props {
    /** Sizes in design pixels: a window is 810 of them high. */
    width: number;
    height: number;
    depth: number;
    radius?: number;
    pressed?: boolean;
  }

  const { width, height, depth, radius = 12, pressed = false }: Props = $props();
  const id = $props.id();
  const { face, body, box } = $derived(leaning(width, height, depth, radius));
</script>

<!-- A pressed key sinks: it moves down behind its own outline. -->
<svg
  class="key"
  viewBox={box.join(" ")}
  style:width="calc({box[2]} * var(--d))"
  style:height="calc({box[3]} * var(--d))"
  aria-hidden="true"
>
  <clipPath {id}><path d={body} /></clipPath>
  <g clip-path="url(#{id})">
    <g class="cap" style:transform={pressed ? `translateY(${0.8 * depth}px)` : undefined}>
      <path class="side" d={body} />
      <path class="face" d={face} />
    </g>
  </g>
</svg>

<style>
  .key {
    display: block;
  }

  .side {
    fill: var(--side);
  }

  .face {
    fill: var(--face);
  }

  .cap,
  .side,
  .face {
    transition:
      transform 160ms ease-out,
      fill 160ms;
  }
</style>
