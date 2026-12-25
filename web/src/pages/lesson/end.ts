/** The end of a text: it comes while somebody types, because nobody needs it before. */
import { replay } from "../../engine/replay";
import { characters } from "../../engine/typing";
import { testAt, usualIn, wrongIn } from "../../learn/free";
import params from "../../../../shared/params.json";
import { loadCommon } from "../../learn/content";
import type { Course } from "../../learn/types";
import { LETTERS_IN_A_WORD, type Stroke } from "../../model";
import { app, type Outcome } from "../../state/app.svelte";
import { countOf } from "../me/language";
import { afterLetters } from "../start/placing";
import { type Advice, adviceFor } from "./advice";
import { type Scene, scenesOf } from "./scenes";
import type { Task } from "./task";
import type { Reach } from "./told";

export { default as Arrival } from "./Arrival.svelte";
export { isFree, nextOf } from "./next";
export { default as Scene } from "./Scene.svelte";
export { default as TestEnd } from "../free/TestEnd.svelte";

/** What the end of a speed test tells, or nothing when it was something else. */
export function testIn({ run }: Outcome, strokes: readonly Stroke[]) {
  const test = testAt(run.place);
  if (!test) return undefined;
  const { slipped } = replay(run.lines.join(run.glue), run.manner, strokes, run.glue);
  const wrong = wrongIn(characters(run.lines.join(run.glue)), slipped);
  return { test, usual: usualIn(run, app.runs), wrong };
}

const READING = new Set(["words", "sentences", "text", "challenge", "hard"]);

/**
 * The speed of whoever has learnt the letters here, once it is enough for all that they write: the
 * hours outside the app are many more. Nothing when it was said already.
 */
function everydaySpeed(course: Course): number | undefined {
  const { path, runs, settings } = app;
  const after = afterLetters(course);
  if (settings.everyday || !path || !after) return undefined;
  const known = path.finished || path.unit.number >= after.number;
  const quick = path.usual >= params.start.speed * LETTERS_IN_A_WORD;
  const learnt = runs.some(({ place }) => place.startsWith(`stop:${course.units[0]?.id}.`));
  if (!known || !quick || !learnt) return undefined;
  app.set("everyday", true);
  return path.usual;
}

/** What the new keys of a unit that was just passed are worth, in words. */
async function reachOf({ unit }: Task, { opened, run }: Outcome): Promise<Reach | undefined> {
  if (!opened || !unit?.keys.length || !app.course) return undefined;
  // Without a network there may be no list, and the end does not wait for it.
  const words = await loadCommon(run.language).catch(() => []);
  const before = app.course.units[app.course.units.indexOf(unit) - 1];
  const [had, now] = [before?.known ?? new Set<string>(), unit.known].map((keys) =>
    countOf(words, keys),
  );
  return had !== undefined && now !== undefined && now > had
    ? { before: had, now, all: words.length }
    : undefined;
}

export async function whatToTell(
  task: Task,
  outcome: Outcome,
  strokes: readonly Stroke[],
): Promise<{
  readonly advice: Advice | undefined;
  readonly reach: Reach | undefined;
  readonly scenes: readonly Scene[];
}> {
  const { stop, unit } = task;
  const { course, settings } = app;
  return {
    advice: adviceFor(outcome.run, strokes, outcome.usual, !stop || READING.has(stop.kind)),
    reach: await reachOf(task, outcome),
    scenes: course
      ? scenesOf(
          outcome,
          unit,
          course,
          settings,
          app.today,
          app.wallet.earned,
          everydaySpeed(course),
        )
      : [],
  };
}
