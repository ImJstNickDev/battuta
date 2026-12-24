<script lang="ts">
  import { findKey, KEYS, type Key as KeyPlace } from "../data/keyboard";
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
  /** From the middle of a key to the middle of the fingertip on it. */
  const TIP = 38;
  const THICK = 50;
  const at = (lane: number, row: number): Point => [
    (lane - 5.5 + (row - REST) * LEAN) * U,
    (row - REST) * U,
  ];
  const placeOf = ({ lane, row }: KeyPlace) => at(lane, row);

  /** A key: flat, and leaning like its column. */
  const shape = (width: number, height = U - 6) =>
    `M${-(width + LEAN * height) / 2} ${-height / 2}h${width}l${LEAN * height} ${height}h${-width}z`;
  const CAP = shape(U - 6);
  const BAR = shape(6.2 * U);
  const SHIFT = shape(1.7 * U);
  const BAR_AT = at(4.9, 4);

  /** The digits have a row only when they are needed. */
  const top = $derived(KEYS.some(({ character, row }) => row === 0 && known.has(character)) ? 0 : 1);
  const keys = $derived(KEYS.filter(({ row }) => row >= top));
  const capital = $derived(wanted !== undefined && findKey(wanted)?.shift === true);
  const target = $derived(wanted === undefined || wanted === " " ? undefined : findKey(wanted)?.key);
  const mistaken = $derived(slipped === undefined ? undefined : findKey(slipped)?.key);
  const bar = $derived(wanted === " ");

  const SHIFTS: readonly [Point, Point] = [at(-2.4, 3), at(11.1, 3)];

  /** Where each finger rests, and where it leaves the window. */
  const HOMES: readonly { lane: number; foot: number }[] = [
    { lane: 0, foot: -334 },
    { lane: 1, foot: -278 },
    { lane: 2, foot: -222 },
    { lane: 3, foot: -166 },
    { lane: 6, foot: 72 },
    { lane: 7, foot: 128 },
    { lane: 8, foot: 184 },
    { lane: 9, foot: 240 },
  ];
  /** A finger is a line with a round end. It stops on the lower part of its key: the letter stays in sight. */
  const bend = (foot: number, [x, y]: Point): Point => [x + (foot - x) * 0.3, y + 118];
  const reach = (foot: number, to: Point) =>
    `M${foot} ${FOOT + 60}C${foot} 196 ${bend(foot, to).join(" ")} ${to[0]} ${to[1] + TIP}`;
  /** Its nail, turned like the end of the finger. */
  const nail = (foot: number, to: Point) => {
    const [x, y] = [to[0], to[1] + TIP];
    const [bx, by] = bend(foot, to);
    const length = Math.hypot(bx - x, by - y);
    return `M${x} ${y - 1}l${((bx - x) / length) * 9} ${((by - y) / length) * 9}`;
  };

  const cubic = (a: number, b: number, c: number, d: number, t: number) =>
    a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3;

  /** How far a resting finger is from the left, at some height. */
  const across = (finger: number, y: number) => {
    const { lane = 0, foot = 0 } = HOMES[finger] ?? {};
    const to = at(lane, REST);
    const [bx, by] = bend(foot, to);
    let [low, high] = [0, 1];
    for (let step = 0; step < 20; step++) {
      const middle = (low + high) / 2;
      if (cubic(FOOT + 60, 196, by, to[1] + TIP, middle) > y) low = middle;
      else high = middle;
    }
    return cubic(foot, foot, bx, to[0], low);
  };

  /** Where the fingers of a hand part: the palm goes up to there, and between them it has a round edge. */
  const PARTING = 184;
  const HANDS = [
    { fingers: [0, 1, 2, 3], thumb: "M-112 320C-104 240-94 208-78 172", web: "C-162 246-146 262-116 268" },
    { fingers: [4, 5, 6, 7], thumb: "M16 320C6 240-2 208-12 172", web: "C70 246 52 262 24 268" },
  ].map(({ fingers, thumb, web }, hand) => {
    const places = fingers.map((finger) => across(finger, PARTING));
    const [outer, inner] = hand === 0 ? [places[0], places[3]] : [places[3], places[0]];
    return {
      fingers,
      thumb,
      palm: `M${outer} 320V${PARTING}H${inner}V216${web}V320z`,
      partings: places.slice(1).map((place, index) => {
        const before = places[index] ?? 0;
        return { x: (before + place) / 2, r: (place - before - THICK) / 2 };
      }),
    };
  });

  /** The side of the Shift to hold: a little finger does it, of the hand that does not type. */
  const held = $derived(capital && target ? (target.finger < 4 ? 1 : 0) : undefined);
  const LITTLE = [0, 7] as const;
  const footOf = (finger: number) => HOMES[finger]?.foot ?? 0;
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
  </defs>

  {#each keys as key (key.character)}
    {@const [x, y] = placeOf(key)}
    <path class="cap" class:wanted={key === target} class:slipped={key === mistaken} transform="translate({x} {y})" d={CAP} />
  {/each}
  <path class="cap" class:wanted={bar} class:slipped={slipped === " "} transform="translate({BAR_AT})" d={BAR} />
  {#each SHIFTS as place, side (side)}
    <path class="cap" class:hidden={!capital} class:wanted={side === held} transform="translate({place})" d={SHIFT} />
  {/each}

  {#each HANDS as { fingers, thumb, palm }, hand (hand)}
    <g class="hand" style:stroke-width={THICK}>
      <path class="palm" d={palm} mask="url(#partings-{hand})" />
      <path class:hidden={bar && hand === 1} d={thumb} />
      {#each fingers as finger (finger)}
        <!-- When it goes, its knuckle stays. -->
        <path class:hidden={!away(finger)} d="M{across(finger, PARTING)} {PARTING}v60" />
        <path class:hidden={away(finger)} d={reach(footOf(finger), at(HOMES[finger]?.lane ?? 0, REST))} />
      {/each}
    </g>
    <g class="nails">
      {#each fingers as finger (finger)}
        <path class:hidden={away(finger)} d={nail(footOf(finger), at(HOMES[finger]?.lane ?? 0, REST))} />
      {/each}
    </g>
  {/each}

  <!-- Above the hands: every letter can always be read. -->
  {#each keys as key (key.character)}
    {@const [x, y] = placeOf(key)}
    <text
      x={x - 5}
      y={y + 1}
      class:known={known.has(key.character)}
      class:wanted={key === target}
      class:slipped={key === mistaken}>{key.character}</text
    >
  {/each}

  <!-- A finger for every key, all hidden but one: to show what is already drawn is the least work. -->
  <g class="moving">
    {#each keys as key (key.character)}
      {@const foot = footOf(key.finger)}
      {@render pressing(reach(foot, placeOf(key)), nail(foot, placeOf(key)), key === target)}
    {/each}
    {#each SHIFTS as place, side (side)}
      {@const foot = footOf(LITTLE[side] ?? 0)}
      {@render pressing(reach(foot, place), nail(foot, place), side === held)}
    {/each}
    {@render pressing(HANDS[1]?.thumb ?? "", "M-12 172l3 9", bar)}
  </g>
</svg>

{#snippet pressing(line: string, tip: string, shown: boolean)}
  <g class:hidden={!shown}>
    <path class="edge" d={line} />
    <path d={line} />
    <path class="nail" d={tip} />
  </g>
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

  .cap.wanted {
    fill: var(--you);
  }

  .cap.slipped {
    fill: var(--wrong);
  }

  text {
    fill: color-mix(in oklab, var(--later), var(--ink) 45%);
    font-size: 28px;
    font-weight: 600;
    text-anchor: middle;
  }

  text.known {
    fill: var(--ink);
  }

  text.wanted {
    fill: var(--on-you);
  }

  text.slipped {
    fill: #ffffff;
  }

  .hand,
  .nails,
  .moving {
    fill: none;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .hand {
    stroke: var(--hand);
  }

  .palm {
    fill: var(--hand);
    stroke: none;
  }

  .nails {
    stroke: color-mix(in oklab, var(--hand), var(--ground) 62%);
    stroke-width: 24;
  }

  .moving {
    stroke: var(--ink);
    stroke-width: 50;
  }

  .edge {
    stroke: var(--ground);
    stroke-width: 60;
  }

  .moving .nail {
    stroke: var(--ground);
    stroke-width: 24;
  }
</style>
