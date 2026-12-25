<script lang="ts">
  import type { Snippet } from "svelte";
  import type { Typed } from "../../engine/session";
  import { loadLayout } from "../../learn/content";
  import type { Score } from "../../model";
  import { m } from "../../paraglide/messages";
  import { app } from "../../state/app.svelte";
  import Copying from "./Copying.svelte";
  import Question from "./Question.svelte";

  interface Props {
    title: string;
    lead: string;
    /** The place of its run. */
    place: string;
    ondone: (score: Score) => void;
    /** The other ways out of here. */
    children: Snippet;
  }

  const { title, lead, place, ondone, children }: Props = $props();

  /** Real sentences: about half a minute for whoever is quick. */
  const WORDS = 14;

  /** What makes the texts is heavy, and whoever starts from zero never needs it here. */
  async function write(): Promise<string> {
    const { language, layout } = app.settings;
    const [{ textForTest }, keyboard] = await Promise.all([
      import("../../learn/texts"),
      loadLayout(layout),
    ]);
    const { lines } = await textForTest({
      language,
      layout: keyboard,
      length: { words: WORDS },
      of: "sentences",
      seed: app.runs.filter((run) => run.place.startsWith("start:")).length,
      hidden: new Set(app.info?.hidden[language]),
    });
    return lines.join(" ");
  }

  async function finish(text: string, { strokes, at }: Typed): Promise<void> {
    const { run } = await app.finish({
      place,
      lines: [text],
      glue: " ",
      manner: "flow",
      strokes,
      at,
    });
    ondone(run.score);
  }
</script>

<Question {title} {lead} over={false}>
  {#await write() then text}
    <Copying {text} ondone={(typed) => void finish(text, typed)} />
  {:catch}
    <p>{app.online ? m.app_failed_more() : m.app_failed_offline()}</p>
  {/await}
  <p class="ways">{@render children()}</p>
</Question>

<style>
  .ways {
    font-size: max(1.125rem, calc(23 * var(--d)));
  }
</style>
