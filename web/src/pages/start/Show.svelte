<script lang="ts">
  import TextButton from "../../look/TextButton.svelte";
  import type { Score } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import type { Step } from "./Climb.svelte";
  import Line from "./Line.svelte";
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

  const place = `start:${app.settings.language}`;
  let usual = $state.raw<Score>();
  let covered = $state.raw<Score>();
  /** There is nothing more to type. */
  let over = $state(false);
</script>

<!-- For whoever can type already: a line in their own way, then one with the hands covered. -->
{#if !usual}
  <Line
    title={m.start_line()}
    lead={m.start_line_more()}
    {place}
    ondone={(score) => {
      usual = score;
      over = isSlow(score);
    }}
  >
    <TextButton label={m.start_line_back()} onpress={onback} />
  </Line>
{:else if !over}
  <Line
    title={m.start_covered()}
    lead={m.start_covered_more()}
    place="{place}.covered"
    ondone={(score) => {
      covered = score;
      over = true;
    }}
  >
    <TextButton label={m.start_covered_no()} onpress={() => (over = true)} />
  </Line>
{:else}
  <Verdict {usual} {covered} {steps} {here} {onbegin} />
{/if}
