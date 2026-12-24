<script lang="ts">
  import { findKey, KEYS, type Key as KeyPlace, REST_KEY } from "../data/keyboard";
  import { LEAN, type Point } from "./stairs";

  interface Props {
    /** The letters already met: the others are pale. */
    known: ReadonlySet<string>;
    /** The character to press, if it has to be shown. */
    wanted?: string | undefined;
    /** The key just pressed by mistake. */
    slipped?: string | undefined;
  }

  const { known, wanted, slipped }: Props = $props();

  /** From a key to the next one, and the row where the hands rest. */
  const U = 68;
  const REST = 2;
  const FOOT = 250;
  const THICK = 54;
  const at = (lane: number, row: number): Point => [
    (lane - 5.5 + (row - REST) * LEAN) * U,
    (row - REST) * U,
  ];
  const placeOf = ({ lane, row }: KeyPlace) => at(lane, row);

  /** A key: flat, and leaning like its column. */
  const shape = (width: number, height = U - 8) =>
    `M${-(width + LEAN * height) / 2} ${-height / 2}h${width}l${LEAN * height} ${height}h${-width}z`;
  const CAP = shape(U - 14);
  const BAR = shape(6.2 * U);
  const SHIFT = shape(1.7 * U);
  const BAR_AT = at(4.9, 4);
  const SHIFTS: readonly [Point, Point] = [at(-2.4, 3), at(11.1, 3)];

  /** The digits have a row only when they are needed. */
  const top = $derived(KEYS.some(({ character, row }) => row === 0 && known.has(character)) ? 0 : 1);
  const keys = $derived(KEYS.filter(({ row }) => row >= top));
  const capital = $derived(wanted !== undefined && findKey(wanted)?.shift === true);
  const target = $derived(wanted === undefined || wanted === " " ? undefined : findKey(wanted)?.key);
  const mistaken = $derived(slipped === undefined ? undefined : findKey(slipped)?.key);
  const bar = $derived(wanted === " ");

  /** Where each finger rests, and where it leaves the window. */
  const HOMES: readonly { lane: number; foot: number }[] = [
    { lane: 0, foot: -334 },
    { lane: 1, foot: -278 },
    { lane: 2, foot: -222 },
    { lane: 3, foot: -166 },
    { lane: 6, foot: 86 },
    { lane: 7, foot: 142 },
    { lane: 8, foot: 198 },
    { lane: 9, foot: 254 },
  ];
  /** Where the fingers of a hand part. */
  const PARTING = 178;
  const cubic = (a: number, b: number, c: number, d: number, t: number) =>
    a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3;
  type Curve = readonly [Point, Point, Point, Point];
  const draw = ([from, ...rest]: Curve) => `M${from}C${rest.join(" ")}`;
  /** How far a curve that goes up is from the left, at some height. */
  const across = ([a, b, c, d]: Curve, y: number) => {
    let [low, high] = [0, 1];
    for (let step = 0; step < 20; step++) {
      const middle = (low + high) / 2;
      if (cubic(a[1], b[1], c[1], d[1], middle) > y) low = middle;
      else high = middle;
    }
    return cubic(a[0], b[0], c[0], d[0], low);
  };

  /** A finger is a line with a round end, on the middle of its key. */
  const FINGERS = HOMES.map(({ lane, foot }) => {
    const [x, y] = at(lane, REST);
    const rest: Curve = [[foot, FOOT + 60], [foot, 196], [x + (foot - x) * 0.3, y + 150], [x, y]];
    return { rest, knuckle: across(rest, PARTING) };
  });
  const NOWHERE: Curve = [[0, 0], [0, 0], [0, 0], [0, 0]];
  const restOf = (finger: number) => FINGERS[finger]?.rest ?? NOWHERE;
  const knuckleOf = (finger: number) => FINGERS[finger]?.knuckle ?? 0;
  /** It leaves for another key, but its knuckle stays where it is. */
  const reach = (finger: number, [x, y]: Point): Curve => {
    const knuckle = knuckleOf(finger);
    const long = PARTING + 14 - y;
    return [
      [knuckle, PARTING + 14],
      [knuckle + (knuckle - x) * 0.1, PARTING + 14 - 0.4 * long],
      [x + (knuckle - x) * 0.25, y + 0.4 * long],
      [x, y],
    ];
  };

  /** Its nail holds the letter of the key, and turns with the finger. */
  const NAIL = "M-18 11V-3C-18-15-10-21 0-21S18-15 18-3V11Q18 19 10 19H-10Q-18 19-18 11z";
  const turn = ([, , [bx, by], [x, y]]: Curve) => (Math.atan2(x - bx, by - y) * 180) / Math.PI;

  /** The letters that a finger touches on its way are written again, in another colour where it is. */
  const touched = (curve: Curve, row: number) =>
    KEYS.filter((other) => {
      const [x, y] = placeOf(other);
      return other.row > row && Math.abs(across(curve, y) - x) < THICK / 2 + 10;
    });

  /** The palm goes up to where the fingers part, and between them it has a round edge. */
  const THUMBS = ["M-112 320C-108 262-92 206-74 156", "M36 320C30 262 14 206-6 156"] as const;
  const WEBS = ["C-162 246-146 262-116 268", "C84 246 66 262 40 268"] as const;
  const HANDS = [[0, 1, 2, 3] as const, [4, 5, 6, 7] as const].map((fingers, hand) => {
    const places = fingers.map(knuckleOf);
    const [outer, inner] = hand === 0 ? [places[0], places[3]] : [places[3], places[0]];
    return {
      fingers,
      thumb: THUMBS[hand] ?? "",
      palm: `M${outer} 320V${PARTING}H${inner}V216${WEBS[hand]}V320z`,
      partings: places.slice(1).map((place, index) => {
        const before = places[index] ?? 0;
        return { x: (before + place) / 2, r: (place - before - THICK) / 2 };
      }),
    };
  });
  const THUMB_ENDS = [
    { place: [-74, 156], angle: 20 },
    { place: [-6, 156], angle: -21 },
  ] as const;

  /** The keys where the fingers rest are always in sight. */
  const stateOf = ({ character }: KeyPlace) =>
    known.has(character) || REST_KEY.includes(character) ? "known" : "";

  /** The side of the Shift to hold: a little finger does it, of the hand that does not type. */
  const held = $derived(capital && target ? (target.finger < 4 ? 1 : 0) : undefined);
  const LITTLE = [0, 7] as const;
  const away = (finger: number) =>
    finger === target?.finger || (held !== undefined && finger === LITTLE[held]);
</script>

<svg
  viewBox="-480 {(top - REST) * U - 34} 960 {FOOT + 34 - (top - REST) * U}"
  preserveAspectRatio="xMidYMax meet"
  aria-hidden="true"
>
  <defs>
    {#each HANDS as { partings }, hand (hand)}
      <mask id="partings-{hand}" maskUnits="userSpaceOnUse" x="-500" y="-120" width="1000" height="520">
        <path fill="#fff" d="M-500-120H500V400H-500z" />
        {#each partings as { x, r } (x)}<circle cx={x} cy={PARTING} {r} />{/each}
      </mask>
    {/each}
    <clipPath id="backs"><path d="M-500 {PARTING + 8}H500V400H-500z" /></clipPath>
    <!-- Away from what is shown and hidden: a mask that changes lays the whole drawing out again. -->
    {#each keys as key, index (key.character)}
      <mask id="finger-{index}" maskUnits="userSpaceOnUse" x="-500" y="-120" width="1000" height="520">
        <path class="finger" d={draw(reach(key.finger, placeOf(key)))} />
      </mask>
    {/each}
  </defs>

  <path class="cap" class:wanted={bar} class:slipped={slipped === " "} transform="translate({BAR_AT})" d={BAR} />
  {#each SHIFTS as place, side (side)}
    <g class:hidden={side !== held} transform="translate({place})">
      <path class="cap wanted" d={SHIFT} />
    </g>
  {/each}

  {#each HANDS as { fingers, thumb, palm }, hand (hand)}
    <g class="hand">
      <path class="palm" d={palm} mask="url(#partings-{hand})" />
      <g class:hidden={bar && hand === 1}>
        <path d={thumb} />
        {@render nail(THUMB_ENDS[hand]?.place ?? [0, 0], THUMB_ENDS[hand]?.angle ?? 0)}
      </g>
      {#each fingers as finger (finger)}
        <path clip-path="url(#backs)" d={draw(restOf(finger))} />
        <g class:hidden={away(finger)}>
          <path d={draw(restOf(finger))} />
          {@render nail(restOf(finger)[3], turn(restOf(finger)))}
        </g>
      {/each}
    </g>
  {/each}

  <!-- Above the hands: every letter can always be read. -->
  {#each keys as key (key.character)}
    {@render letter(key, stateOf(key))}
  {/each}

  <!-- A finger for every key, all hidden but one: to show what is already drawn is the least work. -->
  <g class="moving">
    {#each keys as key, index (key.character)}
      {@const curve = reach(key.finger, placeOf(key))}
      <g class:hidden={key !== target}>
        {@render pressing(curve)}
        {#each touched(curve, key.row) as other (other.character)}
          {@render letter(other, stateOf(other))}
          <g mask="url(#finger-{index})">{@render letter(other, "over")}</g>
        {/each}
        {@render letter(key, "wanted")}
      </g>
    {/each}
    {#each SHIFTS as place, side (side)}
      <g class:hidden={side !== held}>{@render pressing(reach(LITTLE[side] ?? 0, place))}</g>
    {/each}
    <g class:hidden={!bar}>
      <path d="M22 240C16 214 4 184-6 156" />
      {@render nail(THUMB_ENDS[1].place, THUMB_ENDS[1].angle)}
    </g>
  </g>

  {#each keys as key (key.character)}
    <g class="mistake" class:hidden={key !== mistaken}>
      <path transform="translate({placeOf(key)})" d={CAP} />
      {@render letter(key, "")}
    </g>
  {/each}
</svg>

{#snippet nail(place: Point, angle: number)}
  <path class="nail" transform="translate({place}) rotate({angle})" d={NAIL} />
{/snippet}

{#snippet letter(key: KeyPlace, state: string)}
  {@const [x, y] = placeOf(key)}
  <text class={state} {x} y={y + 9}>{key.character}</text>
  <!-- The two keys that can be felt without looking. -->
  {#if key.character === "f" || key.character === "j"}<path class="ridge {state}" d="M{x - 8} {y + 17}h16" />{/if}
{/snippet}

{#snippet pressing(curve: Curve)}
  <path d={draw(curve)} />
  {@render nail(curve[3], turn(curve))}
{/snippet}

<style>
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .hidden {
    visibility: hidden;
  }

  .cap {
    fill: var(--later);
  }

  /* White is what to strike now, here as everywhere. */
  .cap.wanted {
    fill: var(--strike);
  }

  .cap.slipped,
  .mistake path {
    fill: var(--wrong);
  }

  text {
    fill: color-mix(in oklab, var(--ground), var(--ink) 50%);
    stroke: none;
    font-size: 28px;
    font-weight: 600;
    text-anchor: middle;
  }

  text.known {
    fill: var(--ink);
  }

  .ridge {
    stroke: var(--ink);
    stroke-width: 3;
  }

  text.wanted {
    fill: var(--on-strike);
  }

  .ridge.wanted {
    stroke: var(--on-strike);
  }

  text.over {
    fill: var(--on-you);
  }

  .mistake text {
    fill: #ffffff;
  }

  /* The hands are yours, like the ball: petrol, and the finger that has to move is in full colour. */
  .hand,
  .moving,
  .finger {
    fill: none;
    stroke-width: 54;
    stroke-linecap: round;
  }

  .finger {
    stroke: #ffffff;
  }

  .hand {
    stroke: var(--hand);
  }

  .palm {
    fill: var(--hand);
    stroke: none;
  }

  .moving {
    stroke: var(--you);
  }

  .nail {
    fill: color-mix(in oklab, var(--hand), var(--ground) 70%);
    stroke: none;
  }

  .moving .nail {
    fill: var(--strike);
  }
</style>
