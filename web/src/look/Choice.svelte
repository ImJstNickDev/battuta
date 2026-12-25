<script lang="ts" generics="Value extends string | number | boolean">
  import Disc from "./Disc.svelte";
  import { calm, during, LEAN, type Point } from "./stairs";
  import Upright from "./Upright.svelte";

  interface Props {
    label: string;
    options: readonly { readonly value: Value; readonly label: string; readonly disabled?: boolean }[];
    /** Nothing is on while it is not one of the options. */
    value?: Value | undefined;
    onchoose?: (value: Value) => void;
    help?: string;
    /** The blocks before the words, on one line: for short answers, many of them in a column. */
    beside?: boolean;
  }

  let { label, options, value = $bindable(), onchoose, help = "", beside = false }: Props = $props();

  const id = $props.id();
  let blocks: HTMLElement;
  /** Somebody is choosing here: the ball comes to the block that is on. */
  let held = $state(false);
  /** Where the ball jumps from: the middle of the top of the last block. */
  let from: Point | undefined;

  const topOf = (block: Element | null | undefined): Point | undefined => {
    if (!block) return undefined;
    const { left, right, top, height } = block.getBoundingClientRect();
    // The box around a leaning block is wider than its top.
    return [(left + right - LEAN * height) / 2, top];
  };

  function choose(next: Value): void {
    from = topOf(blocks.querySelector(".on"));
    value = next;
    onchoose?.(next);
  }

  function hop(ball: HTMLElement): void {
    const to = topOf(ball.parentElement);
    if (!from || !to || calm()) return;
    const start: Point = [from[0] - to[0], from[1] - to[1]];
    from = undefined;
    const frames = Array.from({ length: 13 }, (_, index) => {
      const [x, y] = during(start, [0, 0], 22, index / 12);
      // Its block leans, and it does not.
      return { transform: `translate(${x - LEAN * y}px, ${y}px) skewX(calc(-1 * var(--lean)))` };
    });
    ball.animate(frames, 280);
  }
</script>

<!-- Leaning blocks side by side: the one that is on is ink, and stands taller. Many options make
     columns, so that they can be read as a list. -->
<div
  class="choice"
  class:beside
  role="radiogroup"
  aria-labelledby="{id}-label"
  aria-describedby={help ? `${id}-help` : undefined}
>
  <div>
    <p class="label" id="{id}-label">{label}</p>
    {#if help}<p id="{id}-help">{help}</p>{/if}
  </div>
  <div
    class="blocks"
    class:many={options.length > 6}
    bind:this={blocks}
    onfocusin={() => (held = true)}
    onfocusout={() => (held = false)}
  >
    {#each options as option (option.value)}
      {@const on = option.value === value}
      <label class:on class:off={option.disabled}>
        <input
          type="radio"
          name={id}
          checked={on}
          disabled={option.disabled}
          onchange={() => choose(option.value)}
        />
        <span><Upright text={option.label} /></span>
        {#if on && held}<i {@attach hop}><Disc /></i>{/if}
      </label>
    {/each}
  </div>
</div>

<style>
  .label {
    font-size: 1.5rem;
    font-weight: 800;
    letter-spacing: -0.01em;
    line-height: 1.2;
  }

  .blocks {
    display: flex;
    flex-wrap: wrap;
    /* When they stand in more rows, the ball touches the block above, but not its words. */
    gap: 1rem 4px;
    align-items: end;
    /* The first corner stands under the words, and there is room for the ball. */
    margin: 1.75rem 0 0 1.25rem;
  }

  .many {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--widest, 14rem)), 1fr));
    max-width: 64rem;
  }

  label {
    position: relative;
    display: grid;
    align-content: center;
    min-width: 4rem;
    min-height: 3rem;
    padding: 0.375rem 1.25rem;
    background: var(--later);
    font-weight: 700;
    line-height: 1.2;
    cursor: pointer;
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  label:hover {
    background: color-mix(in oklab, var(--later), var(--ink) 14%);
  }

  /* It grows upwards, into the space above it: nothing else moves. */
  .on,
  .on:hover {
    min-height: 3.5rem;
    margin-top: -0.5rem;
    padding-top: 0.875rem;
    background: var(--done);
    color: var(--on-done);
  }

  .off,
  .off:hover {
    background: none;
    cursor: auto;
  }

  label:has(:focus-visible) {
    z-index: 1;
    outline: 4px solid var(--ink);
    outline-offset: 4px;
  }

  /* The real button lies over its whole block. */
  input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: inherit;
  }

  i {
    position: absolute;
    z-index: 2;
    bottom: 100%;
    left: calc(50% - 0.5625rem);
    width: 1.125rem;
    height: 1.125rem;
    pointer-events: none;
    transform: skewX(calc(-1 * var(--lean)));
    transform-origin: 50% 100%;
  }

  .beside {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 0 1.5rem;
    align-items: center;
  }

  .beside .blocks {
    grid-area: 1 / 1;
    flex-wrap: nowrap;
  }

  /* The block that is on stands taller: without it the words are on one line with the answers. */
  .beside > * {
    margin-top: 0.5rem;
  }

  .beside label {
    justify-items: center;
    padding-inline: 1rem;
  }

  @media (max-width: 480px) {
    .beside {
      gap: 0 1rem;
    }

    .beside .label {
      font-size: 1.25rem;
    }

    .beside label {
      min-width: 3.5rem;
      padding-inline: 0.75rem;
    }
  }
</style>
