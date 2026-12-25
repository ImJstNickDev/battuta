<script lang="ts">
  import { named } from "../../app/names";
  import { makesSense } from "../../learn/look";
  import TextButton from "../../look/TextButton.svelte";
  import { accuracyOf, type Score } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import Climb, { type Step } from "./Climb.svelte";
  import { afterLetters, verdictOf, wordsOf } from "./placing";

  interface Props {
    usual: Score;
    /** The line typed with the hands covered, if it was finished. */
    covered: Score | undefined;
    steps: readonly Step[];
    here: number;
    onbegin: (after: boolean) => void;
  }

  const { usual, covered, steps, here, onbegin }: Props = $props();

  const verdict = $derived(verdictOf(usual, covered));
  const right = (score: Score) => m.start_right({ right: accuracyOf(score) });

  /** What was measured, then what follows from it. */
  const [title, lead] = $derived.by(() => {
    const words = wordsOf(usual);
    if (verdict === "slow")
      return [makesSense(usual) ? m.start_speed({ words }) : right(usual), m.start_slow_more()];
    if (verdict === "ready")
      return [m.start_skip({ words: wordsOf(covered ?? usual) }), m.start_skip_more()];
    if (verdict === "slips") return [right(covered ?? usual), m.start_slips_more()];
    // A speed made of wrong letters is not one.
    return [
      covered && makesSense(covered)
        ? m.start_eyes_both({ words, covered: wordsOf(covered) })
        : m.start_eyes_one({ words }),
      m.start_eyes_more(),
    ];
  });
  const after = $derived(verdict === "ready");
  /** The way ahead ends where the path would begin. */
  const ahead = $derived.by(() => {
    const unit = after && app.course ? afterLetters(app.course) : undefined;
    return unit ? [...steps.slice(0, -1), { name: named(unit.names) }] : steps;
  });
</script>

<Climb
  {title}
  {lead}
  steps={ahead}
  {here}
  answer={after ? m.start_words() : m.start_letters()}
  label={m.start_go_on()}
  deaf={1200}
  onpress={() => onbegin(after)}
>
  {#if verdict !== "slow"}
    <TextButton
      label={after ? m.start_letters_no() : m.start_words_no()}
      onpress={() => onbegin(!after)}
    />
  {/if}
</Climb>
