/**
 * The numbers of the key logs, for the pages about them and for the texts made for one person.
 * They stay in the memory of the page and nowhere else: they hold times, so nothing of them may be
 * left once the logs are erased.
 */
import params from "../../../shared/params.json" with { type: "json" };
import { handOn, sortIn } from "../learn/measure";
import { dueOf, type Met, metIn } from "../learn/due";
import { typedAsUsual } from "../learn/look";
import { isLeft, turnOf } from "../learn/turns";
import { type Numbers, numbersOf } from "../metrics/run";
import { type Hand, slowPairs, timesOf } from "../metrics/times";
import type { Layout } from "../learn/types";
import type { Run } from "../model";
import { app } from "./app.svelte";

const known = new Map<string, Promise<Numbers | undefined>>();

async function read(run: Run): Promise<Numbers | undefined> {
  const [strokes, course] = await Promise.all([app.strokes(run.id), app.courseIn(run.language)]);
  return strokes.length > 0 ? numbersOf(run, sortIn(course)(run), strokes) : undefined;
}

function once(run: Run): Promise<Numbers | undefined> {
  let numbers = known.get(run.id);
  if (!numbers) {
    numbers = read(run);
    known.set(run.id, numbers);
    numbers.catch(() => known.delete(run.id));
  }
  return numbers;
}

/**
 * The numbers of some runs, in the same order, without those whose key log is gone. `letters`: the
 * latest are enough, as soon as they have so many. The logs that only the server has are asked for
 * one at a time: when one does not arrive, those before it are left out, and tried the next time.
 * `leaving`: nobody waits for them any more.
 */
export async function numbersIn(
  runs: readonly Run[],
  letters = Number.POSITIVE_INFINITY,
  leaving?: AbortSignal,
): Promise<readonly Numbers[]> {
  const found: Numbers[] = [];
  let typed = 0;
  for (const run of runs.toReversed()) {
    if (typed >= letters || leaving?.aborted) break;
    if (run.at < app.erased) {
      known.delete(run.id);
      continue;
    }
    let numbers: Numbers | undefined;
    try {
      numbers = await once(run);
    } catch {
      break;
    }
    if (!numbers) continue;
    found.push(numbers);
    if (numbers.sort !== "paced") typed += numbers.typed;
  }
  return found.toReversed();
}

/** What advice, pairs and letters are worked out from: the latest runs on the keyboard in use. */
export const recentNumbers = (): Promise<readonly Numbers[]> =>
  numbersIn(
    typedAsUsual(app.runs).filter(({ layout }) => layout === app.settings.layout),
    params.metrics.recent,
  );

/** The hand of who is typing now, with the digits where they type them. */
export const handNow = (layout: Layout): Hand => handOn(layout, app.settings.digits === "keypad");

/** Whether a slow pair has exercises these days: half of them do not, unless somebody wants all. */
export const isTrained = (pair: string): boolean =>
  !app.settings.compare || !isLeft(pair, turnOf(app.today));

/** The pairs to train now: those that take this person longer than the others, the worst first. */
export async function slowNow(): Promise<readonly string[]> {
  const { layout } = app;
  if (!layout) return [];
  return slowPairs(timesOf(await recentNumbers(), handNow(layout))).filter(isTrained);
}

/** When each character was typed on the keyboard in use, and how well it held. */
export const metNow = async (): Promise<ReadonlyMap<string, Met>> =>
  metIn(
    app.runs.filter(({ layout }) => layout === app.settings.layout),
    await recentNumbers(),
  );

/** What to measure again, among the characters that somebody knows. */
export const dueNow = async (learnt: ReadonlySet<string>): Promise<readonly string[]> =>
  dueOf(await metNow(), learnt, app.today);
