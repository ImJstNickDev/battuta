<script lang="ts" module>
  import type { Person } from "../../api/generated/Person";

  export interface Lane {
    readonly id: number;
    readonly person: Person;
    readonly me: boolean;
    /** How much of the text is behind, from 0 to 1. */
    readonly at: number;
    readonly place?: number | null;
    /** False while their network is gone, or once they have left. */
    readonly here?: boolean;
  }
</script>

<script lang="ts">
  import Disc from "../../look/Disc.svelte";
  import { m } from "../../paraglide/messages";

  interface Props {
    lanes: readonly Lane[];
    /** Lanes to draw at least: the others wait for somebody. */
    room?: number;
    /** What it is, for who listens. */
    label: string;
    /** `large`: two or three lanes that fill their page. `small`: a picture beside its words. */
    size?: "" | "large" | "small";
  }

  const { lanes, room = 0, label, size = "" }: Props = $props();

  /** The names take the room of the longest one. */
  const letters = $derived(Math.max(3, ...lanes.map(({ person }) => person.name.length)));
</script>

<!-- A lane for each: the start leans as everything does, so all of them are as long. -->
<ul
  class="track {size}"
  class:waiting={room > 0}
  style:--count={Math.max(room, lanes.length)}
  style:--letters={letters}
  aria-label={label}
  aria-hidden={size === "small"}
>
  {#each lanes as { id, person, me, at, place, here = true }, index (id)}
    <li class:me class:away={!here} style:--index={index}>
      <p>{person.name}</p>
      <div class="lane">{#if !here}<small>{m.rivals_race_away()}</small>{/if}<span style:--at={at}><Disc look={person.ball} /></span></div>
      {#if place}<b>{place}</b>{/if}
    </li>
  {/each}
  {#each { length: room - lanes.length }, index (index)}
    <li style:--index={lanes.length + index} aria-hidden="true"><div class="lane"></div></li>
  {/each}
</ul>

<style>
  .track {
    /* As thin as the window asks, and never thinner than a name. */
    --lane: max(1.375rem, calc(34 * var(--d)));
    --gap: 3px;
    --type: max(1.0625rem, calc(0.46 * var(--lane)));
    /* How much of the window a long name can take. */
    --share: 34%;
    --names: calc((0.62 * var(--letters) + 0.75) * var(--type));
    --shift: calc((var(--lane) + var(--gap)) * 5 / 12);

    display: grid;
    /* A long name does not make the lanes longer than the window. */
    grid-template-columns: minmax(0, 1fr);
    gap: var(--gap);
    padding-right: calc(0.7 * var(--lane) + 0.5rem);
  }

  /* Who has come matters more than how long the lanes are. */
  .waiting {
    --share: 56%;
  }

  .large {
    --share: 44%;
    --type: max(1.25rem, calc(26 * var(--d)));
    /* Eight of them end inside the window too. */
    --lane: clamp(
      2.5rem,
      (var(--height) - 4.5rem - 240 * var(--d)) / var(--count) - var(--gap),
      64 * var(--d)
    );
    --gap: 4px;
  }

  .small {
    --lane: 1.25rem;

    padding: 0;
  }

  li {
    position: relative;
    display: grid;
    grid-template-columns: min(var(--names), var(--share)) minmax(0, 1fr);
    gap: 1.25rem;
    align-items: center;
    height: var(--lane);
    margin: 0 calc((var(--count) - 1 - var(--index)) * var(--shift)) 0
      calc(var(--index) * var(--shift));
  }

  p {
    overflow: clip;
    font-size: var(--type);
    line-height: 1.2;
    text-align: right;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .large p {
    font-weight: 700;
  }

  .lane {
    grid-column: 2;
    height: 100%;
    background: var(--later);
    transform: skewX(var(--lean));
    container-type: inline-size;
  }

  .lane span {
    /* Others are ink, unless they wear something. */
    --you: var(--ink);

    display: block;
    width: var(--lane);
    height: var(--lane);
    /* The transform alone moves: no layout while somebody types. */
    transform: translateX(calc(var(--at) * (100cqi - var(--lane)))) skewX(calc(-1 * var(--lean)));
    transition: transform 260ms linear;
    will-change: transform;
  }

  /* Under the ball, at the end that it reaches last. */
  small {
    position: absolute;
    top: 50%;
    right: calc(var(--lane) + 0.5rem);
    font-size: 1rem;
    line-height: 1;
    transform: translateY(-50%) skewX(calc(-1 * var(--lean)));
  }

  .me p {
    color: var(--you);
    font-weight: 800;
  }

  .me .lane span {
    --you: inherit;
  }

  .away span {
    opacity: 0.55;
  }

  /* The place, past the end of the lane. */
  b {
    position: absolute;
    left: calc(100% + 0.5rem);
    font-size: calc(0.8 * var(--lane));
    font-weight: 800;
    line-height: 1;
  }

  .small li {
    grid-template-columns: minmax(0, 1fr);
  }

  .small p {
    display: none;
  }

  .small .lane {
    grid-column: 1;
  }

  @media (max-width: 860px) {
    li {
      gap: 0.5rem;
    }
  }

  /* More of a long name. */
  @media (max-width: 480px) {
    .large {
      --type: 1.0625rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .lane span {
      transition: none;
    }
  }
</style>
