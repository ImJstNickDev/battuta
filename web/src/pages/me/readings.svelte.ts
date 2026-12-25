/** Reads the runs in question and their keys, and says when it has finished. */
import params from "../../../../shared/params.json" with { type: "json" };
import { loadCommon } from "../../learn/content";
import { isLook, looksOf } from "../../learn/look";
import { sortIn } from "../../learn/measure";
import type { Course, Layout } from "../../learn/types";
import type { Numbers, Sort } from "../../metrics/run";
import type { Run } from "../../model";
import { app } from "../../state/app.svelte";
import { handNow, isTrained, numbersIn } from "../../state/numbers";
import { keysOf, oldWayOf, rawOf, speedsOf, textsOf } from "./facts";
import { type Chosen, runsNow } from "./filter.svelte";
import { kindIn } from "./kinds";
import { knownOf } from "./language";
import { type Example, examplesOf } from "./slips";
import { take } from "./take";

/** Enough to find some mistakes of every kind. */
const SOME = 20;

/** The mistakes of the latest runs, the latest first. */
export async function examplesIn(runs: readonly Run[]): Promise<readonly Example[]> {
  const found: Example[] = [];
  for (const run of runs.slice(-SOME).toReversed()) {
    try {
      found.push(...examplesOf(run, await app.strokes(run.id)));
    } catch {
      // Without a network these examples are missing, and the numbers are still there.
      break;
    }
  }
  return found;
}

export function readings(chosen: () => Chosen, period: () => number) {
  let course = $state.raw<Course>();
  let layout = $state.raw<Layout>();
  let words = $state.raw<readonly string[]>([]);
  let numbers = $state.raw<readonly Numbers[]>();
  let ofTexts = $state.raw<readonly Numbers[]>();

  const { language, layout: keyboard, kind } = $derived(chosen());
  $effect(() =>
    take(Promise.all([app.courseIn(language), app.keyboard(keyboard)]), (loaded) => {
      [course, layout] = loaded;
    }),
  );
  $effect(() =>
    take(loadCommon(app.settings.language), (loaded) => {
      words = loaded;
    }),
  );

  const ready = $derived(course?.language === language && layout?.id === keyboard);
  const kindOf = $derived(ready && course ? kindIn(course) : undefined);
  const runs = $derived.by(() => {
    const some = runsNow(chosen(), period());
    return kind && kindOf ? some.filter((run) => kindOf(run) === kind) : some;
  });
  const sortOf = $derived.by(() => {
    const sort = ready && course ? sortIn(course) : () => "practice" as const;
    // Whoever has chosen one kind of text compares it with itself.
    return (run: Run): Sort =>
      kind && sort(run) === "practice" && !isLook(run.place) ? "text" : sort(run);
  });

  // Asked again when the network is back: what was missing can come.
  const asked = $derived(ready ? { runs, online: app.online } : undefined);
  $effect(() =>
    asked
      ? take(numbersIn(asked.runs, params.metrics.recent), (found) => {
          numbers = found;
        })
      : undefined,
  );

  // After the others: most of them are the same runs, and nobody reads a key log twice.
  $effect(() =>
    asked && numbers
      ? take(
          numbersIn(
            asked.runs.filter((run) => sortOf(run) === "text"),
            params.metrics.recent,
          ),
          (found) => {
            ofTexts = found;
          },
        )
      : undefined,
  );

  const speeds = $derived(kindOf && speedsOf(runs, sortOf, kindOf, app.today));
  const keys = $derived(layout && numbers && keysOf(numbers, handNow(layout), isTrained));
  const texts = $derived(layout && ofTexts && textsOf(ofTexts, handNow(layout)));
  const raw = $derived(
    speeds && numbers && ofTexts && rawOf(speeds.latest, [...numbers, ...ofTexts]),
  );
  /** Some of the runs are only on the server, and it does not answer. */
  const partial = $derived(
    !!keys &&
      keys.letters < params.metrics.recent &&
      keys.runs < runs.filter(({ at }) => at >= app.erased).length,
  );
  return {
    get runs() {
      return runs;
    },
    get course() {
      return course;
    },
    get layout() {
      return layout;
    },
    get partial() {
      return partial;
    },
    get speeds() {
      return speeds;
    },
    /** The usual speed with the wrong keys too. */
    get raw() {
      return raw;
    },
    /** The speed of whoever looked at the keys before, in the language of these numbers. */
    get old() {
      return course && oldWayOf(app.runs, course.language);
    },
    /** Each time that somebody has typed a line with the hands covered. */
    get looks() {
      return looksOf(
        app.runs.filter((run) => run.layout === keyboard),
        language,
      );
    },
    get keys() {
      return keys;
    },
    get texts() {
      return texts;
    },
    get known() {
      return app.path && words.length > 0 ? knownOf(words, app.path) : undefined;
    },
  };
}
