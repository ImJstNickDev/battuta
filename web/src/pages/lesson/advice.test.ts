import { expect, it } from "vitest";
import { scoreOf } from "../../engine/replay";
import type { Run, Stroke } from "../../model";
import { adviceFor } from "./advice";

const typed = (line: string, keys: string, beat: number, pauseAt: readonly number[] = []) => {
  let at = 0;
  const strokes: Stroke[] = Array.from(keys, (key, index) => {
    if (index > 0) at += pauseAt.includes(index) ? 4000 : beat;
    return { key, at, hold: 60 };
  });
  const run: Run = {
    id: "",
    at: 0,
    day: "2026-12-25",
    place: "stop:it.fj.1",
    language: "it",
    layout: "it-linux",
    lines: [line],
    glue: " ",
    manner: "stop",
    grain: 1,
    score: scoreOf(line, "stop", strokes, " "),
  };
  return [run, strokes] as const;
};
const LONG =
  "la luna guarda dal tetto il gatto che dorme sul letto e la notte passa piano sopra le case";

it("names the letter that slipped again and again", () => {
  const [run, strokes] = typed("fjfjfjfjfj", "fjdfjdfjdfjfj", 300);
  expect(adviceFor(run, strokes, 200, false)).toEqual({
    kind: "letter",
    letter: "f",
    times: 3,
    all: 5,
  });
});

it("says nothing when the numbers do not say it", () => {
  const [run, strokes] = typed(LONG, LONG, 300);
  expect(adviceFor(run, strokes, 200, true)).toBeUndefined();
  // Slow and wrong here and there: nobody knows why.
  const [bad, wrong] = typed("casa nove pile", "czasza nxovxe xpile", 400);
  expect(adviceFor(bad, wrong, 200, true)).toBeUndefined();
});

it("tells hurry from pauses", () => {
  const [run, strokes] = typed("casa nove pile", "czasza nxovxe xpile", 100);
  expect(adviceFor(run, strokes, 200, true)).toEqual({ kind: "hurry", count: 5 });
  const [still, slow] = typed(LONG, LONG, 300, [10, 30, 50]);
  expect(adviceFor(still, slow, 200, true)).toEqual({ kind: "pauses" });
  expect(adviceFor(still, slow, 200, false)).toBeUndefined();
});
