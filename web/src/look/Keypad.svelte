<script lang="ts">
  import { isThumb } from "../learn/layouts";
  import type { Layout } from "../learn/types";
  import { m } from "../paraglide/messages";
  import { draw, FOOT, PARTING } from "./hands";
  import { isDigit, PAD_KEYS, padFinger, padOf, underneath } from "./keypad";
  import Nail from "./Nail.svelte";

  interface Props {
    /** It knows which fingers somebody uses. */
    layout: Pick<Layout, "out">;
    /** Every character met so far: the digits that are not there yet are not drawn. */
    known: ReadonlySet<string>;
    /** What to type now: a digit, or a space, which Enter gives too. */
    wanted?: string | undefined;
  }

  const { layout, known, wanted }: Props = $props();
  const id = $props.id();

  const pad = $derived(padOf(layout));
  const press = $derived(isDigit(wanted) ? wanted : wanted === undefined ? undefined : "\n");
  const moving = $derived(press === undefined ? undefined : padFinger(layout, press));
  const moved = $derived(press === undefined ? 0 : pad.move(press));
  const hidden = $derived(press === undefined ? "" : underneath(pad, press));
</script>

<!-- The size of the other drawing, so that the hand stays the same when they change places. -->
<div><svg viewBox="-405 -102 1100 {FOOT + 102}" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
  <defs>
    <!-- A finger leaves the palm along a straight line. -->
    <clipPath id="{id}-front"><path d="M-700-500H700V{PARTING + 8}H-700z" /></clipPath>
  </defs>
  <path class="cap" class:wanted={press === "0"} transform="translate({pad.by})" d="M-46 106H132V166H-46z" />
  <path class="cap" class:wanted={press === "\n"} transform="translate({pad.by})" d="M208 38H322V166H208z" />
  <g class="hand" transform="translate({moved})">
    <path class="palm" d={pad.hand.palm} />
    {#each pad.resting as [finger, curve] (finger)}
      {#if finger !== moving}
        <path d={draw(curve)} />
        <Nail {curve} />
      {/if}
    {/each}
  </g>
  {#if press !== undefined}
    {@const curve = pad.reach(press)}
    <g class="striking" transform="translate({moved})">
      <path clip-path={moving !== undefined && isThumb(moving) ? undefined : `url(#${id}-front)`} d={draw(curve)} />
      <Nail {curve} />
    </g>
  {/if}
  {#each PAD_KEYS as key (key)}
    {@const [x, y] = pad.place(key)}
    {#if key === "\n"}
      <text class="word" class:struck={press === key} x={294 + pad.by} y="108">{m.hands_enter()}</text>
    {:else if (known.has(key) || key === press) && !hidden.includes(key)}
      <text class:struck={press === key} {x} y={y + 9}>{key}</text>
      {#if key === "5"}<path class="ridge" class:struck={press === key} d="M{x - 8} {y + 17}h16" />{/if}
    {/if}
  {/each}
</svg></div>

<style>
  div {
    position: absolute;
    inset: 0;
    container-type: size;
  }

  svg {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  /* As small as this, the other drawing is not there either. */
  @container (width < 39rem) or (height < 15rem) {
    svg {
      display: none;
    }
  }

  .cap {
    fill: var(--later);
  }

  .cap.wanted {
    fill: var(--strike);
  }

  text {
    fill: var(--ink);
    font-size: 28px;
    font-weight: 600;
    text-anchor: middle;
  }

  .word {
    font-size: 18px;
  }

  .ridge {
    stroke: var(--ink);
    stroke-width: 3;
  }

  text.struck {
    fill: var(--on-strike);
  }

  .ridge.struck {
    stroke: var(--on-strike);
  }

  .hand,
  .striking {
    fill: none;
    stroke: var(--hand);
    stroke-width: 54;
    stroke-linecap: round;
  }

  .striking {
    --nail: var(--strike);

    stroke: var(--you);
  }

  .palm {
    fill: var(--hand);
    stroke: none;
  }

  @media (forced-colors: active) {
    .cap.wanted {
      stroke: var(--ink);
      stroke-width: 3;
    }
  }
</style>
