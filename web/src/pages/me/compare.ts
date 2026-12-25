/** Whether exercises on slow pairs help this person, from months of key logs. */
import params from "../../../../shared/params.json" with { type: "json" };
import { wholeIn } from "../../learn/measure";
import * as turns from "../../learn/turns";
import type { Layout } from "../../learn/types";
import { type Comparison, comparisonOf } from "../../metrics/compare";
import { app } from "../../state/app.svelte";
import { handNow, numbersIn } from "../../state/numbers";

const { latest, turns: fewest } = params.compare;

/** `leaving` ends it: months of key logs are not read behind somebody who has begun to type. */
export async function comparisonOn(
  layout: Layout,
  leaving: AbortSignal,
): Promise<Comparison | undefined> {
  const { today } = app;
  const now = turns.turnOf(today);
  const from = turns.beginningOf(now - latest - 2);
  const runs = app.runs.filter((run) => run.layout === layout.id && run.day >= from);
  // Months of key logs are not read for whoever cannot have an answer yet.
  if (new Set(runs.map(({ day }) => turns.turnOf(day))).size <= fewest) return undefined;
  const languages = [...new Set(runs.map(({ language }) => language))];
  const isWhole = new Map(
    await Promise.all(
      languages.map(async (one) => [one, wholeIn(await app.courseIn(one))] as const),
    ),
  );
  const whole = new Set(runs.filter((run) => isWhole.get(run.language)?.(run)).map(({ id }) => id));
  const numbers = await numbersIn(runs, Number.POSITIVE_INFINITY, leaving);
  if (leaving.aborted) return undefined;
  return comparisonOf(numbers, ({ id }) => whole.has(id), handNow(layout), turns, today);
}
