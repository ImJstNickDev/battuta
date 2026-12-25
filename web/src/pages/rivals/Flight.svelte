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
  import { flight, HOLE, roomFor, seen, sizeOf } from "./flight";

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
  const size = $derived(stage && sizeOf(stage));
  const shown = $derived.by(() => {
    if (!stage || !size) return [];
    const mine = people.findIndex(({ me }) => me);
    return seen(people.length, mine, roomFor(stage, size));
  });
  const above = $derived(stage && size ? Math.min(empty, roomFor(stage, size) - shown.length) : 0);
  const treads = $derived(
    stage && size ? flight(shown.length + above, stage, size).toReversed() : [],
  );

  /** Letters that a line has room for. The list of everybody has all the titles. */
  const LINE = 25;
  const wide = $derived((stage?.width ?? 0) >= 700);
  const plated = ({ plate }: Person): boolean => wide && plate !== "plain";
  const besides = ({ name, title }: Person): boolean =>
    title !== "" && wide && name.length + titleOf(title).length < LINE;
</script>

<!-- The first one stands on the highest step, everybody on their own. -->
<div class="flight" {@attach staged((room) => (stage = room))}>
  {#if size}
    <div style:--ball="{size.ball}px" style:--line="{size.line}px">
      {#each treads.slice(0, above) as { x, width, height } (x)}
        <i class="step" style:left="{x}px" style:width="{width}px" style:height="{height}px"></i>
      {/each}
      <ol aria-label={label}>
        {#each shown as at (at)}
          {@const one = people[at]}
          {@const { x, width, height, top } = treads[above + shown.indexOf(at)] ?? { x: 0, width: 0, height: 0, top: [0, 0] }}
          {#if at === HOLE}
            <li class="hole" style:left="{top[0]}px" style:bottom="{height}px">
              <button type="button" class="link" onclick={onall}>{m.rivals_others({ count: total - shown.length + 1 })}</button>
            </li>
          {:else if one}
            <li class:me={one.me} value={one.place}>
              <span class="step" style:left="{x}px" style:width="{width}px" style:height="{height}px">
                {#if one.place}<b>{one.place}</b>{/if}
              </span>
              <span class="ball" style:left="{top[0]}px" style:bottom="{height}px"><Disc look={one.person.ball} /></span>
              <p
                class:plated={plated(one.person)}
                style:right="calc(100% - {top[0]}px + {size.ball / 2 + 12}px)"
                style:bottom="{height}px"
              >
                {#if plated(one.person)}<Plate look={one.person.plate} me={one.me} />{/if}
                <span>
                  <strong>{one.person.name}</strong>
                  {#if besides(one.person)}<small>{titleOf(one.person.title)}</small>{/if}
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
    --you: var(--done);

    position: absolute;
    width: var(--ball);
    margin-left: calc(var(--ball) / -2);
  }

  .me .ball {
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

  @media (max-width: 700px) {
    strong {
      font-size: 1.0625rem;
    }

    p span {
      font-size: 1rem;
    }
  }
</style>
