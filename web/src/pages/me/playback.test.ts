import { expect, test } from "vitest";
import { CORRECTED, RIGHT, UNTOUCHED, WRONG } from "../../engine/typing";
import type { Manner } from "../../model";
import { run as make, typed } from "./fixtures";
import { linesOf, playbackOf, pressesAt } from "./playback";

const run = (text: string, manner: Manner) => make({ lines: [text], manner });

test("a long pause counts as in the score", () => {
  const { times, length } = playbackOf(run("abc", "stop"), typed("abc", { 2: 60_000 }));
  expect(times).toEqual([0, 100, 5100]);
  expect(length).toBe(5100);
});

test("shows the letter that did not move the ball, until the right one comes", () => {
  const played = playbackOf(run("abc", "stop"), typed("axxbc"));
  expect(played.after(3)).toEqual({ position: 1, marks: [RIGHT, WRONG, UNTOUCHED], held: "x" });
  expect(played.after(4)).toEqual({ position: 2, marks: [RIGHT, CORRECTED, UNTOUCHED] });
  // Two wrong presses in a row are one mistake.
  expect(played.slips).toEqual([1]);
});

test("goes back as well as forward", () => {
  const played = playbackOf(run("abcd", "word"), typed("abcd"));
  const early = played.after(2);
  played.after(4);
  expect(played.after(2)).toEqual(early);
});

test("in a text that goes on, a mistake stays where it was made", () => {
  const played = playbackOf(run("casa", "flow"), typed("cxsa"));
  expect(played.after(4).marks).toEqual([RIGHT, WRONG, RIGHT, RIGHT]);
  expect(played.slips).toEqual([1]);
});

test("knows how many presses are done at a time", () => {
  const played = playbackOf(run("abc", "stop"), typed("abc"));
  expect([-1, 0, 99, 100, 900].map((time) => pressesAt(played, time))).toEqual([0, 1, 1, 2, 3]);
});

test("cuts a line that is too long after a space, and loses no letter", () => {
  const one = make({ lines: ["il vicino pota", "la siepe"] });
  const { cells } = playbackOf(one, []);
  const words = (columns: number) =>
    linesOf(one, cells, columns).map((line) => line.cells.join(""));
  expect(words(40)).toEqual(["il vicino pota ", "la siepe"]);
  expect(words(9)).toEqual(["il vicino ", "pota la ", "siepe"]);
  // A word longer than the window stays whole.
  expect(words(4)).toEqual(["il ", "vicino ", "pota ", "la ", "siepe"]);
  expect(linesOf(one, cells, 9).map(({ from }) => from)).toEqual([0, 10, 18]);
});
