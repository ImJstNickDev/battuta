import { expect, it } from "vitest";
import { ERASE, ERASE_WORD, type Manner } from "../model";
import { pack, unpack } from "./log";
import { replay, scoreOf } from "./replay";
import { below, codeOf, mess, randomFrom, textOf, timed } from "./typist";
import { CORRECTED, RIGHT, Typing, UNTOUCHED, WRONG } from "./typing";

const MANNERS: Manner[] = ["stop", "word", "flow"];

const keysOf = (text: string) =>
  Array.from(text, (key, index) => ({ key, at: index * 100, hold: 50 }));

it("says what every press did, once everything is known", () => {
  const { presses, reached } = replay("il gatto", "flow", keysOf("il gtto"));
  expect(presses.map(({ stroke, cell, did }) => [stroke.key, cell, did])).toEqual([
    ["i", 0, "right"],
    ["l", 1, "right"],
    [" ", 2, "right"],
    ["g", 3, "right"],
    ["t", 5, "right"],
    ["t", 6, "right"],
    ["o", 7, "right"],
  ]);
  expect(reached).toBe(8);
});

it("scores a text left before its end", () => {
  expect(scoreOf("il gatto", "stop", keysOf("il hga"))).toEqual({
    version: 1,
    typed: 5,
    right: 4,
    kept: 5,
    time: 500,
  });
  // The skipped letter was met, and never typed.
  expect(scoreOf("il gatto dorme", "flow", keysOf("il gtto d"))).toMatchObject({
    typed: 10,
    right: 9,
    kept: 9,
  });
  expect(scoreOf("il gatto", "stop", [])).toMatchObject({ typed: 0, right: 0, kept: 0, time: 0 });
});

it("counts five seconds at most for a pause", () => {
  const strokes = [
    { key: "i", at: 0, hold: 0 },
    { key: "l", at: 200.3, hold: 0 },
    { key: " ", at: 60_200.3, hold: 0 },
    { key: "x", at: 60_300.4, hold: 0 },
  ];
  expect(scoreOf("il gatto", "stop", strokes).time).toBe(5300.4);
});

it("never counts the indentation of code", () => {
  expect(scoreOf("a {\n    b\n}", "stop", keysOf("a {\nb\n}"), "\n")).toMatchObject({
    typed: 7,
    right: 7,
    kept: 7,
  });
});

it("agrees with the text typed live, whoever types", async () => {
  const random = randomFrom(2026);
  for (let person = 0; person < 3000; person++) {
    const code = person % 4 === 3;
    const glue = code ? "\n" : " ";
    const manner = MANNERS[person % 3] ?? "stop";
    const text = code
      ? codeOf(random, 1 + below(random, 6))
      : textOf(random, 1 + below(random, 14));
    const plain = text.replaceAll(/^ +/gmu, "");
    const keys = mess(random, plain, [0, 0.03, 0.1, 0.4][below(random, 4)] ?? 0);

    const typing = new Typing(text, manner, glue);
    const shown = typing.cells.map(() => UNTOUCHED as number);
    // One check for each press would take most of the time of this test.
    let wrong = 0;
    for (const key of keys) {
      const changed =
        key === ERASE ? typing.erase() : key === ERASE_WORD ? typing.eraseWord() : typing.type(key);
      // A surface that repaints only what it is told shows the truth.
      for (const cell of changed) {
        if (shown[cell] === typing.mark(cell)) wrong += 1;
        shown[cell] = typing.mark(cell);
      }
    }
    expect(wrong).toBe(0);
    expect(typing.cells.map((_, cell) => typing.mark(cell))).toEqual(shown);

    const strokes = timed(random, keys);
    // Packing takes time: a few of them are enough.
    const log = person % 100 === 0 ? await unpack(await pack(strokes)) : strokes;
    const again = replay(text, manner, log, glue);
    expect(again.marks).toEqual(shown);
    expect(again.slipped).toEqual(typing.cells.map((_, cell) => typing.slipped(cell)));
    expect(again.presses).toHaveLength(keys.length);
    expect(again.reached).toBe(typing.reached);

    // What the marks promise each other.
    const broken = typing.cells.filter((_, cell) => {
      const mark = typing.mark(cell);
      return (
        (mark === RIGHT && typing.slipped(cell)) ||
        (mark === CORRECTED && !typing.slipped(cell)) ||
        (mark !== UNTOUCHED && cell > typing.position) ||
        (mark === WRONG && manner === "stop" && cell !== typing.position)
      );
    });
    expect(broken).toEqual([]);
    const score = scoreOf(text, manner, log, glue);
    expect(score.right).toBeGreaterThanOrEqual(0);
    expect(score.right + typing.mistakes).toBe(score.typed);
    expect(score.kept).toBeLessThanOrEqual(score.typed);
    if (typing.finished) {
      expect(score.typed).toBe(text.replaceAll(/^ +/gmu, "").length);
    }
  }
}, 20_000);
