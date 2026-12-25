<script lang="ts">
  import type { Snippet } from "svelte";
  import type { Typed } from "../../engine/session";
  import { loadLayout } from "../../learn/content";
  import type { Run, Score } from "../../model";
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

  type Asked = Pick<Run, "language" | "layout" | "lines">;

  /** What makes the texts is heavy, and whoever starts from zero never needs it here. */
  async function write(): Promise<Asked> {
    const { language, layout } = app.settings;
    const [{ textForTest }, keyboard] = await Promise.all([
      import("../../learn/standalone"),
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
    return { language, layout, lines: [lines.join(" ")] };
  }

  async function finish(asked: Asked, { strokes, at }: Typed): Promise<void> {
    const { run } = await app.finish({
      place,
      ...asked,
      glue: " ",
      manner: "flow",
      strokes,
      at,
    });
    ondone(run.score);
  }
</script>

<Question {title} {lead} over={false}>
  {#await write() then asked}
    <Copying text={asked.lines.join(" ")} ondone={(typed) => void finish(asked, typed)} />
  {:catch}
    <p>{app.online ? m.app_failed() : m.app_failed_offline()}</p>
  {/await}
  <p class="ways">{@render children()}</p>
</Question>

<style>
  .ways {
    font-size: max(1.125rem, calc(23 * var(--d)));
  }
</style>
