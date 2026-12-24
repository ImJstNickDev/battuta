import { describe, expect, it } from "vitest";
import { CORRECTED, RIGHT, Typing, UNTOUCHED, WRONG, characters } from "./typing";

function typeAll(typing: Typing, text: string): void {
  for (const character of characters(text)) typing.type(character);
}

describe("characters", () => {
  it("counts what people see, not code units", () => {
    expect(characters("perché 👍🏽")).toEqual(["p", "e", "r", "c", "h", "é", " ", "👍🏽"]);
  });

  it("treats composed and decomposed accents as the same letter", () => {
    expect(characters("e\u0300")).toEqual(["\u00E8"]);
  });
});

describe("Typing", () => {
  it("finishes a text typed without mistakes", () => {
    const typing = new Typing("così è");
    typeAll(typing, "così è");
    expect(typing.finished).toBe(true);
    expect(typing.mistakes).toBe(0);
    expect(typing.mark(3)).toBe(RIGHT);
  });

  it("moves on after a mistake and remembers it once corrected", () => {
    const typing = new Typing("gatto");
    typeAll(typing, "gst");
    expect(typing.position).toBe(3);
    expect(typing.mark(1)).toBe(WRONG);

    expect(typing.erase()).toBe(2);
    expect(typing.erase()).toBe(1);
    expect(typing.mark(1)).toBe(UNTOUCHED);

    typeAll(typing, "atto");
    expect(typing.finished).toBe(true);
    expect(typing.mark(1)).toBe(CORRECTED);
    expect(typing.mark(2)).toBe(RIGHT);
    expect(typing.mistakes).toBe(1);
  });

  it("ignores keys outside the text", () => {
    const typing = new Typing("a");
    expect(typing.erase()).toBe(-1);
    expect(typing.type("a")).toBe(0);
    expect(typing.type("b")).toBe(-1);
    expect(typing.position).toBe(1);
  });
});
