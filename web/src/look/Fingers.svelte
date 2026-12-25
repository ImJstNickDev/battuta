<script lang="ts">
  import { FINGERS, gripOn, isThumb, systemOf } from "../learn/layouts";
  import { m } from "../paraglide/messages";
  import { draw, FOOT, handsAtHome, tipAtHome, turn, write } from "./hands";

  interface Props {
    /** The fingers that are not used, as in the settings. */
    out: readonly number[];
    onchoose: (out: readonly number[]) => void;
  }

  const { out, onchoose }: Props = $props();

  const id = $props.id();
  const { fingers: used, alone } = $derived(gripOn({ out }));
  const striking = $derived(used.filter((finger) => !isThumb(finger)));
  const sides = $derived(handsAtHome(used));

  /** The last finger stays: somebody has to strike the keys. A thumb needs its hand. */
  const isFixed = (finger: number) =>
    isThumb(finger)
      ? !striking.some((one) => one < 5 === finger < 5)
      : striking.length === 1 && striking[0] === finger;

  const choose = (finger: number, on: boolean) =>
    onchoose(FINGERS.filter((one) => (one === finger ? !on : out.includes(one))));

  /** What the drawing shows: from the left little finger to the right one, and down to the wrists. */
  const [LEFT, TOP, WIDTH] = [-425, -45, 715];
  const HEIGHT = FOOT - TOP;
  const KEY = 60;
</script>

<fieldset aria-describedby="{id}-help">
  <legend>{m.hands_fingers()}</legend>
  <p id="{id}-help">{m.hands_fingers_help()}</p>
  <div style:aspect-ratio="{WIDTH} / {HEIGHT}">
    {#each FINGERS as finger (finger)}
      {@const [x, y] = tipAtHome(finger)}
      <input
        type="checkbox"
        aria-label={m.lesson_finger({ finger: String(finger) })}
        checked={used.includes(finger)}
        disabled={isFixed(finger)}
        style:left="{(100 * (x - KEY / 2 - LEFT)) / WIDTH}%"
        style:top="{(100 * (y - KEY / 2 - TOP)) / HEIGHT}%"
        style:width="{(100 * KEY) / WIDTH}%"
        style:height="{(100 * KEY) / HEIGHT}%"
        onchange={({ currentTarget }) => choose(finger, currentTarget.checked)}
      />
    {/each}
    <svg viewBox="{LEFT} {TOP} {WIDTH} {HEIGHT}" aria-hidden="true">
      {#each sides as { side, palm, fingers } (side)}
        <path class="palm" d={palm} />
        {#each fingers as [finger, curve] (finger)}
          <path d={draw(curve)} />
          <path
            class="nail"
            transform="translate({write(curve[3])}) rotate({turn(curve)})"
            d="M-18 11V-3C-18-15-10-21 0-21S18-15 18-3V11Q18 19 10 19H-10Q-18 19-18 11z"
          />
        {/each}
      {/each}
    </svg>
  </div>
  <!-- One hand cannot hold Shift and reach every key. -->
  <p class="shift" role="status">
    {#if alone}{m.hands_fingers_sticky({ system: systemOf() })}{/if}
  </p>
</fieldset>

<style>
  fieldset {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    padding: 0;
    font-size: var(--label, 1.5rem);
    font-weight: 800;
    letter-spacing: -0.01em;
    line-height: 1.2;
  }

  div {
    position: relative;
    max-width: 38rem;
    margin-top: 1.25rem;
  }

  /* A finger rests on its key. The key of a finger that is not used is still to be chosen. */
  input {
    position: absolute;
    margin: 0;
    background: var(--later);
    appearance: none;
    cursor: pointer;
    transform: skewX(var(--lean));
  }

  /* The finger too can be pressed. */
  input::after {
    position: absolute;
    inset: 0 0 -180%;
    content: "";
  }

  input:checked {
    background: var(--done);
  }

  input:disabled {
    cursor: auto;
  }

  .shift {
    max-width: 32rem;
    margin-top: 1rem;
  }

  .shift:empty {
    margin: 0;
  }

  svg {
    position: relative;
    display: block;
    width: 100%;
    overflow: clip;
    pointer-events: none;
  }

  path {
    fill: none;
    stroke: var(--hand);
    stroke-width: 54;
    stroke-linecap: round;
  }

  .palm {
    fill: var(--hand);
    stroke: none;
  }

  .nail {
    fill: color-mix(in oklab, var(--hand), var(--ground) 70%);
    stroke: none;
  }
</style>
