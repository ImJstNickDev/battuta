import { expect, it } from "vitest";
import { scoreOf } from "../engine/replay";
import { below, mess, pick, randomFrom, textOf, timed } from "../engine/typist";
import { ERASE, type Manner, type Stroke } from "../model";
import { MISTAKES, type Mistake, type Numbers, numbersOf } from "./run";

const MANNERS: Manner[] = ["stop", "flow", "word"];

function numbers(text: string, manner: Manner, strokes: readonly Stroke[], grain = 1): Numbers {
  const score = scoreOf(text, manner, strokes);
  const run = {
    id: "a",
    at: 0,
    day: "2026-01-01",
    layout: "us",
    lines: [text],
    glue: " " as const,
  };
  return numbersOf({ ...run, manner, score, grain }, "text", strokes);
}

/** `|` before a key is a second of thought. Without it a key comes after a tenth of a second. */
function keys(typed: string): Stroke[] {
  let at = -100;
  let slow = false;
  return Array.from(typed).flatMap((key) => {
    if (key === "|") {
      slow = true;
      return [];
    }
    at += slow ? 1000 : 100;
    slow = false;
    return [{ key: key === "<" ? ERASE : key, at, hold: 60 }];
  });
}

const kinds = (one: Numbers): Mistake[] => MISTAKES.filter((kind) => one.mistakes[kind] > 0);

it.each<[Mistake, Manner, string]>([
  ["key", "stop", "il gst|atto dorme"],
  ["skipped", "stop", "il gt|atto dorme"],
  ["added", "stop", "il gsatto dorme"],
  ["doubled", "stop", "il ggatto dorme"],
  ["swapped", "stop", "il gtato dorme"],
  ["swapped", "stop", "il |a|g|t|atto dorme"],
  ["capital", "stop", "il G|gatto dorme"],
  ["key", "flow", "il gstto dorme"],
  ["skipped", "flow", "il gtto dorme"],
  ["added", "flow", "il gsatto dorme"],
  ["doubled", "flow", "il ggatto dorme"],
  ["swapped", "flow", "il agtto dorme"],
  ["capital", "flow", "il Gatto dorme"],
  ["key", "flow", "il gstt|<<<atto dorme"],
  ["skipped", "flow", "il gt|<atto dorme"],
  ["skipped", "word", "il gt|gatto dorme"],
])("calls a mistake by its name: %s, %s", (kind, manner, typed) => {
  const one = numbers("il gatto dorme", manner, keys(typed));
  expect(kinds(one)).toEqual([kind]);
  expect(one.mistakes[kind]).toBe(1);
  expect(one.wrong).toEqual(typed.includes("gs") && kind === "key" ? [["a", "s", 1]] : []);
});

it("counts the presses that came before a mistake was noticed", () => {
  // Three more letters, then a look at the screen.
  expect(numbers("il gatto dorme", "flow", keys("il gstto|<<<<atto dorme")).noticed).toEqual([
    1, 3, 1300,
  ]);
  expect(numbers("il gatto dorme", "stop", keys("il gstto|atto dorme")).noticed).toEqual([
    1, 3, 1300,
  ]);
  // Corrected before anybody could see it, never corrected, or about another mistake.
  expect(numbers("il gatto dorme", "stop", keys("il gsatto dorme")).noticed[0]).toBe(0);
  expect(numbers("il gatto dorme", "flow", keys("il gstto dorme")).noticed[0]).toBe(0);
  expect(numbers("il gatto dorme", "flow", keys("il gstto dirm|<<<orme")).noticed).toEqual([
    1, 2, 1200,
  ]);
});

it("does not take a break for slowness at noticing", () => {
  const typed = keys("il gstto|atto dorme");
  const later = typed.slice(8).map(({ key, at, hold }) => ({ key, at: at + 600_000, hold }));
  const strokes = [...typed.slice(0, 8), ...later];
  expect(numbers("il gatto dorme", "stop", strokes).noticed).toEqual([1, 3, 5300]);
});

it("does not blame Shift for the right key at the wrong moment", () => {
  const text = "un cantano, acqua cielo";
  expect(numbers(text, "flow", keys("my  ")).mistakes).toMatchObject({
    key: 2,
    added: 1,
    capital: 0,
  });
  // The A was right, then the word was erased, and the second time it is not there.
  const erased = numbers(text, "flow", keys("u cant, a\u007F cielo"));
  expect(kinds(erased)).toEqual(["skipped"]);
});

it("takes Enter for a space in prose, also when it comes too early", () => {
  const { mistakes, wrong } = numbers("il gatto dorme", "stop", keys("il gatt\n|o dorme"));
  expect(mistakes).toMatchObject({ skipped: 1, key: 0 });
  expect(wrong).toEqual([]);
});

it("puts every pause where it belongs", () => {
  const text = "la nonna dorme. Che 7 gatti";
  const strokes = keys("la |nonna do|rme|. |Che |7| gatti");
  const { lost, pace, pairs } = numbers(text, "stop", strokes);
  expect(pace).toBe(100);
  expect(lost).toEqual({
    mistakes: [0, 0],
    letters: [14, 0],
    starts: [3, 900],
    hesitations: [1, 900],
    marks: [2, 1800],
    space: [5, 900],
    capitals: [1, 900],
  });
  // The hesitation still says that something was hard, but no more than five times the pace.
  const slow = pairs.find(([first, second]) => first + second === "or");
  expect(slow).toEqual(["o", "r", 1, 1.609]);
  // After a capital the hand is still coming back from Shift.
  expect(pairs.map(([first, second]) => first + second)).not.toContain("Ch");
});

it("finds a place for all the time and for all the mistakes, whoever types", () => {
  const random = randomFrom(12);
  for (let person = 0; person < 600; person++) {
    const text = textOf(random, 6 + below(random, 10));
    const typed = mess(random, text, pick(random, [0, 0.03, 0.1]))
      .join("")
      .replace(/^[\b\u007F]+/u, "");
    const strokes = timed(random, Array.from(typed));
    const manner = MANNERS[person % 3] ?? "stop";
    const one = numbers(text, manner, strokes);
    const mistakes = MISTAKES.reduce((sum, kind) => sum + one.mistakes[kind], 0);
    if (manner === "flow") expect(mistakes).toBe(one.typed - one.right);
    else expect(mistakes).toBeLessThanOrEqual(one.typed - one.right);
    expect(one.letters.reduce((sum, [, strikes]) => sum + strikes, 0)).toBe(one.typed);
    if (!one.lost || manner === "flow") continue;
    // Without skipped letters, all that was met was struck, and the first strike has no pause.
    const lost = Object.values(one.lost).reduce((sum, [, ms]) => sum + ms, 0);
    expect(lost + one.pace * (one.typed - 1)).toBeCloseTo(one.time, 0);
  }
});

it("does not say what it cannot know", () => {
  const short = numbers("il gatto", "stop", keys("il gatto"));
  expect(short.pace).toBe(0);
  expect(short.lost).toBeUndefined();
  expect(short.pairs).toEqual([]);
  const typed = keys("il gatto dorme sul letto");
  expect(numbers("il gatto dorme sul letto", "stop", typed, 1).touch).toEqual([23, 0, 1380]);
  // The clock of Firefox on Windows.
  expect(numbers("il gatto dorme sul letto", "stop", typed, 15.6).touch).toBeUndefined();
});

it("counts every press of a letter, and none of Backspace", () => {
  expect(numbers("il gatto dorme", "stop", keys("il gsatto dorme")).pressed).toBe(15);
  expect(numbers("il gatto dorme", "flow", keys("il gstt|<<<atto dorme")).pressed).toBe(17);
});

it("cuts a run into four parts as long as each other", () => {
  const text = "la casa rossa sta sopra il fiume ".repeat(4).trim();
  // The second half takes twice as long. A wrong key is not one more letter.
  const half = Math.ceil(text.length / 2);
  let at = 0;
  const strokes = Array.from(text).flatMap((key, index) => {
    at += index < half ? 100 : 200;
    const press = { key, at, hold: 60 };
    return index === half - 1 ? [press, { key: "q", at: at + 1, hold: 60 }] : [press];
  });
  const { quarters } = numbers(text, "stop", strokes);
  expect(quarters.map(([letters]) => letters)).toEqual([33, 32, 33, 32]);
  expect(quarters.map(([letters, ms]) => Math.round(ms / letters))).toEqual([100, 100, 200, 200]);
  expect(numbers("il gatto dorme", "stop", keys("il gatto dorme")).quarters).toEqual([]);
});

it("keeps the words of three small letters or more that had no mistake", () => {
  const text = "ora il gatto, l'amico e Marta dormono, il gatto no";
  const { words } = numbers(
    text,
    "stop",
    keys("ora il |gatto, l'amico e Marta dormmono, il gatto no"),
  );
  // The first word has no time for its first letter.
  expect(words.map(([word, times]) => [word, times])).toEqual([["gatto", 2]]);
  const [[, , start, inside] = ["", 0, 0, 0]] = words;
  // Every letter takes a tenth of a second, but the first one took a second once: five at most.
  expect([start, inside]).toEqual([expect.closeTo(Math.LN10, 3), 0]);
});
