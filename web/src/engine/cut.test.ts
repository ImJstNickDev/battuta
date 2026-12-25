import { describe, expect, it } from "vitest";
import { ERASE, type Manner, type Stroke } from "../model";
import { cutShort } from "./cut";
import { scoreOf } from "./replay";

const LINES = [
  "Quel ramo del lago di Como, che volge",
  "a mezzogiorno, tra due catene non",
  "interrotte di monti, tutto a seni.",
];
const TEXT = LINES.join(" ");
const strokesOf = (keys: Iterable<string>): Stroke[] =>
  Array.from(keys, (key, index) => ({ key, at: index * 200, hold: 80 }));

describe("a text left in the middle", () => {
  it.each<Manner>(["stop", "flow", "word"])("ends with its last whole word, in %s", (manner) => {
    const typed = TEXT.slice(0, TEXT.indexOf("catene") + 3);
    const cut = cutShort(LINES, manner, strokesOf(typed));
    expect(cut?.lines).toEqual([LINES[0], "a mezzogiorno, tra due"]);
    const text = cut?.lines.join(" ") ?? "";
    const { typed: letters, right } = scoreOf(text, manner, cut?.strokes ?? []);
    expect([letters, right]).toEqual([text.length, text.length]);
  });

  it("keeps the word that has just been finished, and the whole line", () => {
    const at = (end: string) =>
      cutShort(LINES, "stop", strokesOf(TEXT.slice(0, TEXT.indexOf(end) + end.length)))?.lines;
    expect(at("tra due")?.at(-1)).toBe("a mezzogiorno, tra due");
    expect(at("non")).toEqual(LINES.slice(0, 2));
    expect(at("non ")).toEqual(LINES.slice(0, 2));
  });

  it("leaves the dash of a speech with its first word", () => {
    const lines = ["Quel ramo del lago di Como, che volge a sera. -", "- Ho fame! - disse."];
    const at = (end: string) =>
      cutShort(lines, "stop", strokesOf(lines.join(" ").split(end)[0] + end))?.lines;
    expect(at("- H")).toEqual(lines.slice(0, 1));
    expect(at("- Ho")).toEqual([lines[0], "- Ho"]);
  });

  it("counts the mistakes before the cut, and forgets what comes after it", () => {
    const keys = [TEXT.slice(0, 10), "x", ERASE, TEXT.slice(10, 62), "xx"].flatMap((part) =>
      part === ERASE ? part : Array.from(part),
    );
    const cut = cutShort(LINES, "flow", strokesOf(keys));
    const text = cut?.lines.join(" ") ?? "";
    expect(text.length).toBeLessThanOrEqual(62);
    const score = scoreOf(text, "flow", cut?.strokes ?? []);
    expect(score.typed - score.right).toBe(1);
  });

  it("is not worth keeping when somebody has only looked at it", () => {
    expect(cutShort(LINES, "stop", strokesOf(TEXT.slice(0, 30)))).toBeUndefined();
  });
});
