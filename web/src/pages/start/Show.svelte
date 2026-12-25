<script lang="ts">
  import { coveredPlace, lookPlace } from "../../learn/look";
  import TextButton from "../../look/TextButton.svelte";
  import type { Score } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import type { Step } from "./Climb.svelte";
  import Line from "./Line.svelte";
  import Question from "./Question.svelte";
  import { isSlow } from "./placing";
  import Verdict from "./Verdict.svelte";

  interface Props {
    steps: readonly Step[];
    here: number;
    onback: () => void;
    /** With the letters, or after them. */
    onbegin: (after: boolean) => void;
  }

  const { steps, here, onback, onbegin }: Props = $props();

  const { language } = app.settings;
  let usual = $state.raw<Score>();
  let covered = $state.raw<Score>();
  /** There is nothing more to type. */
  let over = $state(false);
</script>

<!-- For whoever can type already: a line in their own way, then one with the hands covered. -->
{#if !usual}
  <Question title={m.start_line()} lead={m.start_line_more()} over={false}>
    <Line
      place={lookPlace(language)}
      ondone={(score) => {
        usual = score;
        over = isSlow(score);
      }}
    >
      <TextButton label={m.start_line_back()} onpress={onback} />
    </Line>
  </Question>
{:else if !over}
  <Question title={m.start_covered()} lead={m.start_covered_more()} over={false}>
    <Line
      place={coveredPlace(language)}
      ondone={(score) => {
        covered = score;
        over = true;
      }}
    >
      <TextButton label={m.start_covered_no()} onpress={() => (over = true)} />
    </Line>
  </Question>
{:else}
  <Verdict {usual} {covered} {steps} {here} {onbegin} />
{/if}
