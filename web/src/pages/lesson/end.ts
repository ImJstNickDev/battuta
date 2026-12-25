/** The end of a text: it comes while somebody types, because nobody needs it before. */
import { replay } from "../../engine/replay";
import { characters } from "../../engine/typing";
import { testAt, usualIn, wrongIn } from "../../learn/free";
import { marksOf } from "../../learn/path";
import type { Stroke } from "../../model";
import { soundEnd } from "../../state/sounds";
import { app, type Outcome } from "../../state/app.svelte";
import { type Advice, adviceFor } from "./advice";
import { type Scene, scenesOf } from "./scenes";
import type { Task } from "./task";

export { default as Arrival } from "./Arrival.svelte";
export { isFree, nextOf } from "./next";
export { default as Scene } from "./Scene.svelte";
export { default as TestEnd } from "../free/TestEnd.svelte";

/** Milliseconds from here to the first star that the ball touches. */
const FIRST_STAR = 560;
/** What the end of a speed test tells, or nothing when it was something else. */
export function testIn({ run }: Outcome, strokes: readonly Stroke[]) {
  const test = testAt(run.place);
  if (!test) return undefined;
  const { slipped } = replay(run.lines.join(run.glue), run.manner, strokes, run.glue);
  const wrong = wrongIn(characters(run.lines.join(run.glue)), slipped);
  return { test, usual: usualIn(run, app.runs), wrong };
}

const READING = new Set(["words", "sentences", "text", "challenge", "hard"]);

export function whatToTell(
  { stop, unit }: Task,
  outcome: Outcome,
  strokes: readonly Stroke[],
): { readonly advice: Advice | undefined; readonly scenes: readonly Scene[] } {
  const { course, settings } = app;
  const { run, passed, before, after } = outcome;
  const { end, precise, fast } = outcome.marks ?? marksOf(run, outcome.usual);
  void soundEnd({
    stars: passed === false ? 0 : Number(end) + Number(precise) + Number(fast),
    level: after.number > before.number,
    wait: FIRST_STAR,
  });
  return {
    advice: adviceFor(outcome.run, strokes, outcome.usual, !stop || READING.has(stop.kind)),
    scenes: course
      ? scenesOf(outcome, unit, course, settings.form, app.today, app.wallet.earned)
      : [],
  };
}
