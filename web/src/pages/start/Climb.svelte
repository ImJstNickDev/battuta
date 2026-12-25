<script lang="ts" module>
  /** A step of the way: a question, what somebody has answered to it, or a key of the keyboard. */
  export interface Step {
    readonly name: string;
    readonly key?: boolean;
    /** Goes back to the question. */
    readonly onchange?: () => void;
  }
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import SpaceBar from "../../look/SpaceBar.svelte";
  import Stairs from "../../look/Stairs.svelte";
  import TextButton from "../../look/TextButton.svelte";
  import Upright from "../../look/Upright.svelte";
  import { m } from "../../paraglide/messages";
  import Question from "./Question.svelte";

  interface Props {
    title: string;
    lead?: string;
    note?: string;
    steps: readonly Step[];
    here: number;
    /** What the white step says, in one or two words. */
    answer: string;
    /** What the space bar does. Without it, the step waits for something else. */
    label?: string;
    onpress?: () => void;
    /** Milliseconds before the space bar listens, after a text. */
    deaf?: number;
    /** The other things that somebody can say, one on each line. */
    children?: Snippet;
  }

  const {
    title,
    lead = "",
    note = "",
    steps,
    here,
    answer,
    label = "",
    onpress = () => {},
    deaf = 0,
    children,
  }: Props = $props();
</script>

<Question {title} {lead} {note}>
  {#key here}
    <Stairs count={steps.length} {here} from={here - 1} need={290}>
      {#snippet step(index, state)}
        {@const one = steps[index]}
        {#if index === here}
          <div class="strike">
            <h2 style:--letters={Math.max(6, answer.length)}><Upright text={answer} /></h2>
            <div class="others">{@render children?.()}</div>
            {#if label}<SpaceBar {label} {deaf} {onpress} />{/if}
          </div>
        {:else if one}
          <div class="sign" class:key={one.key}>
            <p class:word={one.key && one.name.length > 1}><Upright text={one.name} /></p>
            {#if state === "done" && one.onchange}
              <p class="back">
                <TextButton label={m.start_change()} about={one.name} onpress={one.onchange} />
              </p>
            {/if}
          </div>
        {/if}
      {/snippet}
    </Stairs>
  {/key}
</Question>

<style>
  /* It leans with the step: each line begins further to the right. */
  .others {
    display: grid;
    justify-items: start;
    align-content: start;
    font-size: max(1.125rem, calc(26 * var(--d)));
  }

  /* Many short ones, such as the languages, share their lines: the button stays in sight. */
  .others:has(> :global(:nth-child(4))) {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.25rem;
  }

  /* One line stands up as one piece. */
  .others > :global(*),
  .back {
    transform: skewX(calc(-1 * var(--lean)));
  }

  .sign {
    padding: calc(14 * var(--d)) max(0.5rem, calc(20 * var(--d))) 0 max(0.75rem, calc(18 * var(--d)));
    font-size: max(1.0625rem, calc(21 * var(--d)));
    font-weight: 700;
    line-height: 1.15;
  }

  .key p:first-child:not(.word) {
    font-size: max(2rem, calc(64 * var(--d)));
    line-height: 1;
  }

  /* Enter has a word, not a letter. */
  .word,
  .back {
    font-size: max(1rem, calc(20 * var(--d)));
    font-weight: 500;
  }
</style>
