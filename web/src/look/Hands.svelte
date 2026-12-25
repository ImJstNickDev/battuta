<script lang="ts">
  import type { Attachment } from "svelte/attachments";
  import { chordsFor, isThumb, pressesOf } from "../learn/layouts";
  import type { Layout } from "../learn/types";
  import {
    type Curve,
    draw,
    drawingOf,
    FOOT,
    IDLE,
    keyOf,
    PARTING,
    turn,
    type Words,
    write,
  } from "./hands";

  interface Props {
    layout: Layout;
    /**
     * Every character met so far: the keys of the others are not there. What a text can ask for has
     * to be here, `\n` too, or its key is drawn only when its turn comes.
     */
    known: ReadonlySet<string>;
    /** The character to type, if it has to be shown. */
    wanted?: string | undefined;
    words: Words;
  }

  const { layout, known, wanted, words }: Props = $props();
  const id = $props.id();

  const presses = $derived(
    wanted === undefined
      ? []
      : chordsFor(layout, wanted).flatMap((chord) => pressesOf(layout, chord)),
  );
  const base = $derived(drawingOf(layout, known));
  const foreign = $derived(presses.some((press) => !base.scenes.has(keyOf(press))));
  const drawing = $derived(foreign ? drawingOf(layout, [...known, wanted ?? ""]) : base);

  /**
   * Which press comes now: the next one, once a dead key is down, or what nobody can hold down. A
   * new character starts again.
   */
  let step = $derived.by(() => {
    void wanted;
    return 0;
  });
  function follow({ key, code, repeat }: KeyboardEvent) {
    if (repeat) return;
    // Either Shift is as good as the other.
    const same = press && press.code.replace(/^Shift.*/u, "Shift") === code.replace(/^Shift.*/u, "Shift");
    const modifier = /^(?:Shift|Alt|AltGraph|CapsLock)$/u.test(key);
    if (same && (modifier || key === "Dead") && step < presses.length - 1) step += 1;
    else if (!modifier) step = 0;
  }
  const press = $derived(presses[step] ?? presses[0]);

  /**
   * Everything is drawn beforehand, and a key only changes what is in sight: no layout, no new
   * element. Only the few parts that change are touched, because this runs at every key.
   */
  const stage: Attachment<SVGSVGElement> = (svg) => {
    const { scenes } = drawing;
    const parts = Map.groupBy(
      svg.querySelectorAll<SVGElement>("[data-on], [data-off]"),
      ({ dataset }) => dataset["on"] ?? dataset["off"] ?? "",
    );
    const nothing: ReadonlySet<string> = new Set();
    let now = nothing;
    const show = (next: ReadonlySet<string>) => {
      for (const name of [...now, ...next])
        if (now.has(name) !== next.has(name))
          for (const part of parts.get(name) ?? []) part.classList.toggle("in", next.has(name));
      now = next;
    };
    $effect(() => show(scenes.get(press ? keyOf(press) : IDLE) ?? nothing));
    return () => show(nothing);
  };
</script>

<svelte:window onkeydown={presses.length > 1 ? follow : undefined} />

<div>
  <svg
    viewBox="-585 {drawing.top} 1100 {FOOT - drawing.top}"
    preserveAspectRatio="xMidYMax meet"
    aria-hidden="true"
    {@attach stage}
  >
    <defs>
      <!-- A finger leaves the palm along a straight line. -->
      <clipPath id="{id}-backs"><path d="M-700 {PARTING + 8}H700V500H-700z" /></clipPath>
      <clipPath id="{id}-fronts"><path d="M-700-500H700V{PARTING + 8}H-700z" /></clipPath>
    </defs>

    {#each drawing.caps as { code, path } (code)}
      {#if drawing.needed.has(code)}<path class="cap" d={path} />{/if}
      <path class="cap wanted" data-on={code} d={path} />
    {/each}

    {#each drawing.hands as { id: hand, side: { fingers, thumb, palm }, pose, thumb: resting } (hand)}
      <g class="hand" data-on={hand} transform="translate({write(pose)})">
        <path class="palm" d={palm} />
        {#if resting}
          <g data-off="!{thumb}">
            <path d={draw(resting)} />
            {@render nail(resting)}
          </g>
        {/if}
        {#each fingers as [finger, curve] (finger)}
          {#if finger !== thumb}
            <path clip-path="url(#{id}-backs)" d={draw(curve)} />
            <g data-off="!{finger}">
              <path d={draw(curve)} />
              {@render nail(curve)}
            </g>
          {/if}
        {/each}
      </g>
    {/each}

    <!-- Above the hands: every letter can always be read. The thumb gets to AltGr below the palm, and a
         key that cannot be seen would help nobody. -->
    {#each drawing.letters as { code, text, place: [x, y], ridge } (code)}
      <g data-off="-{code}">
        <text {x} y={y + 9}>{text}</text>
        {#if ridge}<path class="ridge" d="M{x - 8} {y + 17}h16" />{/if}
      </g>
    {/each}
    {#each drawing.caps as { code, word, path, label: [x, y] } (code)}
      {#if code === "AltRight"}<path class="cap wanted" data-on={code} d={path} />{/if}
      {#if drawing.needed.has(code)}
        <g data-off="-{code}"><text class="word" data-off={code} {x} y={y + 7}>{words[word]}</text></g>
      {/if}
      <text class="word struck" data-on={code} {x} y={y + 7}>{words[word]}</text>
    {/each}

    {#each drawing.striking as { id: way, finger, curve, pose, ridge, labels } (way)}
      {@const [x, y] = [curve[3][0] + pose[0], curve[3][1] + pose[1]]}
      <g class="striking" data-on={way}>
        <g transform="translate({write(pose)})">
          <path clip-path={isThumb(finger) ? undefined : `url(#${id}-fronts)`} d={draw(curve)} />
          {@render nail(curve)}
        </g>
        {#if ridge}<path class="ridge" d="M{x - 8} {y + 17}h16" />{/if}
      </g>
      {#each labels as { id: label, text } (label)}
        <text class="struck" data-on={label} {x} y={y + 9}>{text}</text>
      {/each}
    {/each}
  </svg>
</div>

<!-- It holds the letter of the key. -->
{#snippet nail(curve: Curve)}
  <path
    class="nail"
    transform="translate({write(curve[3])}) rotate({turn(curve)})"
    d="M-18 11V-3C-18-15-10-21 0-21S18-15 18-3V11Q18 19 10 19H-10Q-18 19-18 11z"
  />
{/snippet}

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

  /* Under 1rem the letters could not be read, and would only be in the way. */
  @container (width < 39rem) or (height < 15rem) {
    svg {
      display: none;
    }
  }

  [data-on]:not(:global(.in)),
  [data-off]:global(.in) {
    visibility: hidden;
  }

  .cap {
    fill: var(--later);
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

  /* White is what to strike now, here as everywhere. */
  .cap.wanted {
    fill: var(--strike);
  }

  .struck {
    fill: var(--on-strike);
  }

  /* The hands are yours, like the ball: petrol, and the finger that has to move is in full colour. */
  .hand,
  .striking {
    fill: none;
    stroke-width: 54;
    stroke-linecap: round;
  }

  .hand {
    stroke: var(--hand);
  }

  .palm {
    fill: var(--hand);
    stroke: none;
  }

  .striking {
    stroke: var(--you);
  }

  .striking .ridge {
    stroke: var(--on-strike);
  }

  /* White is not there any more: a line says which key it is. */
  @media (forced-colors: active) {
    .cap.wanted {
      stroke: var(--ink);
      stroke-width: 3;
    }
  }

  .nail {
    fill: color-mix(in oklab, var(--hand), var(--ground) 70%);
    stroke: none;
  }

  .striking .nail {
    fill: var(--strike);
  }
</style>
