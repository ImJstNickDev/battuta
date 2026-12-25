<script lang="ts">
  import params from "../../../../shared/params.json" with { type: "json" };
  import Out from "../../app/Out.svelte";
  import Page from "../../app/Page.svelte";
  import { go } from "../../app/router.svelte";
  import { inPercent, vowelIn } from "../../app/numbers";
  import { coveredPlace, leftOf, lookPlace, makesSense } from "../../learn/look";
  import { toTitle } from "../../look/focus";
  import TextButton from "../../look/TextButton.svelte";
  import { accuracyOf, type Score, speedOf } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import { speedWords } from "../me/say";
  import Line from "../start/Line.svelte";

  const { language } = app.settings;
  let usual = $state.raw<Score>();
  let covered = $state.raw<Score>();
  /** A line with too many wrong letters: there is nothing to compare. */
  const wrong = $derived([usual, covered].find((score) => score && !makesSense(score)));

  const share = $derived(usual && covered ? inPercent(leftOf(usual, covered)) : "");

  // Who listens hears what comes after the lines.
  $effect(() => {
    if (wrong || covered) toTitle();
  });

  const frame = { ground: "mint", here: "free", name: m.free_name() } as const;
  const back = () => go("/free", true);
</script>

<!-- How much somebody looks at the keys: the two lines of the first visit, whenever they want. -->
{#if wrong}
  <Out
    {...frame}
    title={m.start_right({ right: accuracyOf(wrong) })}
    lead={m.free_covered_wrong({ needed: params.start.sense })}
    label={m.free_text_gone_go()}
    deaf={1200}
    onpress={back}
  />
{:else if !usual}
  <Page {...frame} title={m.start_line()} lead={m.start_line_more()}>
    <Line place={lookPlace(language)} ondone={(score) => (usual = score)}>
      <TextButton label={m.start_line_back()} onpress={back} />
    </Line>
  </Page>
{:else if !covered}
  <Page {...frame} title={m.start_covered()} lead={m.start_covered_more()}>
    <Line place={coveredPlace(language)} ondone={(score) => (covered = score)}>
      <TextButton label={m.start_covered_no()} onpress={back} />
    </Line>
  </Page>
{:else}
  <Out
    {...frame}
    title={m.free_covered_left({ share, vowel: vowelIn(share) })}
    lead={m.free_covered_told({
      covered: speedWords(speedOf(covered)),
      usual: speedWords(speedOf(usual)),
    })}
    label={m.free_text_gone_go()}
    deaf={1200}
    onpress={back}
  />
{/if}
