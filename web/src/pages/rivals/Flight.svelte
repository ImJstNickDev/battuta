<script lang="ts" module>
  import type { Person } from "../../api/generated/Person";
  import type { Standing } from "../../api/generated/Standing";

  export interface Climber {
    readonly person: Person;
    readonly me: boolean;
    /** Whoever has the same result has the same place. Nothing for who did not get there. */
    readonly place: number | undefined;
    /** What brought them here: "42 words a minute". */
    readonly told: string;
    /** In a wide window its emblem stands before the words. */
    readonly standing?: Standing | undefined;
  }
</script>

<script lang="ts">
  import Disc from "../../look/Disc.svelte";
  import Emblem from "../../look/Emblem.svelte";
  import Plate from "../../look/Plate.svelte";
  import { staged } from "../../look/stage";
  import type { Stage } from "../../look/stairs";
  import { titleOf } from "../../look/titles";
  import { m } from "../../paraglide/messages";
  import { BALLS, flight, HOLE, roomFor, seen, sizeOf, tied } from "./flight";

  interface Props {
    /** The first one first. */
    people: readonly Climber[];
    label: string;
    /** How many they are, when not all of them are here. */
    total?: number;
    /** Steps above everybody, where nobody is. */
    empty?: number;
    /** Shows the ones left out. */
    onall?: () => void;
  }

  const { people, label, total = people.length, empty = 0, onall }: Props = $props();

  let stage = $state.raw<Stage>();
  const steps = $derived(tied(people));
  const few = $derived(steps.length + empty <= 3);
  const size = $derived(stage && sizeOf(stage, steps.length + empty));
  const shown = $derived.by(() => {
    if (!stage || !size) return [];
    const mine = steps.findIndex((step) => step.some(({ me }) => me));
    return seen(steps.length, mine, roomFor(stage, size));
  });
  const above = $derived(stage && size ? Math.min(empty, roomFor(stage, size) - shown.length) : 0);
  const treads = $derived.by(() => {
    if (!stage || !size) return [];
    const balls = shown.map((at) => Math.min(BALLS, steps[at]?.length ?? 1));
    return flight([...balls.toReversed(), ...Array<number>(above).fill(1)], stage, size).toReversed();
  });
  const others = $derived(total - shown.reduce((sum, at) => sum + (steps[at]?.length ?? 0), 0));

  /** Letters that a line has room for. The list of everybody has all the titles. */
  const LINE = 25;
  /** Where there are two or three steps, both names of one have room. */
  const FEW = 52;
  const wide = $derived((stage?.width ?? 0) >= 700);
  const plated = ({ plate }: Person): boolean => wide && plate !== "plain";
  const besides = ({ name, title }: Person): boolean =>
    title !== "" && wide && name.length + titleOf(title).length < LINE;
  /** Both names, or one and how many more. */
  function named(one: Climber, step: readonly Climber[]): string {
    const { name } = one.person;
    const other = step.find((who) => who !== one)?.person.name ?? "";
    if (step.length === 2 && name.length + other.length < (wide && few ? FEW : LINE))
      return m.rivals_two({ one: name, other });
    return m.rivals_tied({ name, count: step.length - 1 });
  }
</script>

<!-- The first one stands on the highest step, everybody on their own. -->
<div class="flight" {@attach staged((room) => (stage = room))}>
  {#if size}
    <div class:few style:--ball="{size.ball}px" style:--line="{size.line}px">
      {#each treads.slice(0, above) as { x, width, height } (x)}
        <i class="step" style:left="{x}px" style:width="{width}px" style:height="{height}px"></i>
      {/each}
      <ol aria-label={label}>
        {#each shown as at (at)}
          {@const step = steps[at] ?? []}
          {@const one = step.find(({ me }) => me) ?? step[0]}
          {@const { x, width, height, top, apart } = treads[above + shown.indexOf(at)] ?? { x: 0, width: 0, height: 0, top: [0, 0], apart: 0 }}
          {#if at === HOLE}
            <li class="hole" style:left="{top[0]}px" style:bottom="{height}px">
              <button type="button" class="link" onclick={onall}>{m.rivals_others({ count: others })}</button>
            </li>
          {:else if one}
            {@const balls = [one, ...step.filter((who) => who !== one)].slice(0, BALLS)}
            <li class:me={one.me} value={one.place}>
              <span class="step" style:left="{x}px" style:width="{width}px" style:height="{height}px">
                {#if one.place}<b>{one.place}</b>{/if}
              </span>
              <!-- The first ball is in front of the others. -->
              {#each balls.toReversed() as { person, me }, behind (behind)}
                <span class="ball" class:mine={me} style:left="{top[0] + (balls.length - 1 - behind) * apart}px" style:bottom="{height}px"><Disc look={person.ball} /></span>
              {/each}
              <p
                class:plated={plated(one.person)}
                style:right="calc(100% - {top[0]}px + {size.ball / 2 + 12}px)"
                style:bottom="{height}px"
              >
                {#if plated(one.person)}<Plate look={one.person.plate} me={one.me} />{/if}
                <span>
                  <strong>{step.length > 1 ? named(one, step) : one.person.name}</strong>
                  {#if step.length === 1 && besides(one.person)}<small>{titleOf(one.person.title)}</small>{/if}
                </span>
                <span class="told">
                  {#if wide && one.standing}<Emblem standing={one.standing} size={28} />{/if}{one.told}
                </span>
              </p>
            </li>
          {/if}
        {/each}
      </ol>
    </div>
  {/if}
</div>

<style>
  .flight {
    position: relative;
    min-width: 0;
    min-height: 0;
    overflow: clip;
  }

  .step {
    position: absolute;
    bottom: 0;
    background: var(--later);
    transform: skewX(var(--lean));
    transform-origin: 0 100%;
  }

  b {
    position: absolute;
    top: 0.25rem;
    left: max(0.625rem, calc(18 * var(--d)));
    font-size: max(1.375rem, calc(40 * var(--d)));
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.1;
    transform: skewX(calc(-1 * var(--lean)));
  }

  .ball {
    /* Others are ink, unless they wear something. */
    --you: var(--ink);

    position: absolute;
    width: var(--ball);
    margin-left: calc(var(--ball) / -2);
  }

  .mine {
    --you: inherit;
  }

  p {
    position: absolute;
    display: grid;
    align-content: center;
    min-height: var(--ball);
    max-height: var(--line);
    line-height: 1.12;
    text-align: right;
    overflow-wrap: anywhere;
  }

  strong {
    font-size: 1.3125rem;
    font-weight: 700;
  }

  p span {
    position: relative;
    font-size: 1.0625rem;
  }

  small {
    font-size: inherit;
  }

  .told {
    display: flex;
    gap: 0.375rem;
    align-items: center;
    justify-content: end;
  }

  .plated {
    padding: 0 1.75rem;
  }

  .me .plated {
    color: var(--on-you);
  }

  .me p {
    color: var(--you);
  }

  .me strong {
    font-weight: 800;
  }

  .hole {
    position: absolute;
    width: max-content;
    transform: translateX(-60%);
  }

  .few strong {
    font-size: max(1.3125rem, calc(30 * var(--d)));
  }

  .few p span {
    font-size: max(1.0625rem, calc(21 * var(--d)));
  }

  @media (max-width: 700px) {
    strong {
      font-size: 1.0625rem;
    }

    p span {
      font-size: 1rem;
    }
  }
</style>
