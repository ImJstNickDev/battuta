import { describe, expect, it } from "vitest";
import type { Glue, Manner } from "../model";
import { below, KEYS, pick, randomFrom, SLIPS, slip, textOf } from "./typist";
import { characters, Typing } from "./typing";

/** Types `keys`, where `<` is Backspace and `«` erases a word. */
function typed(text: string, keys: string, manner: Manner, glue: Glue = " "): Typing {
  const typing = new Typing(text, manner, glue);
  for (const key of characters(keys)) {
    if (key === "<") typing.erase();
    else if (key === "«") typing.eraseWord();
    else typing.type(key);
  }
  return typing;
}

/** One sign for each letter: `.` free, `+` right, `x` wrong, `o` corrected. */
const marks = (typing: Typing) => typing.cells.map((_, cell) => ".+xo"[typing.mark(cell)]).join("");
const slips = (typing: Typing) =>
  typing.cells.map((_, cell) => (typing.slipped(cell) ? "x" : "-")).join("");

describe("characters", () => {
  it("counts what people see, not code units", () => {
    expect(characters("perché 👍🏽")).toEqual(["p", "e", "r", "c", "h", "é", " ", "👍🏽"]);
  });

  it("treats composed and decomposed accents as the same letter", () => {
    expect(characters("e\u0300")).toEqual(["\u00E8"]);
  });
});

describe("stop", () => {
  it("waits for the right key, and remembers the slip", () => {
    const typing = new Typing("gatto");
    expect(typing.type("g")).toEqual([0]);
    expect(typing.type("s")).toEqual([1]);
    expect(marks(typing)).toBe("+x...");
    expect(typing.position).toBe(1);
    expect(typing.type("d")).toEqual([]);
    expect(typing.type("a")).toEqual([1]);
    expect(marks(typing)).toBe("+o...");
    expect(typing.mistakes).toBe(1);
    expect(typing.reached).toBe(2);
  });

  it("has no use for Backspace", () => {
    const typing = typed("gatto", "ga<<«", "stop");
    expect(typing.position).toBe(2);
    expect(typing.erase()).toEqual([]);
  });

  it("ignores what comes after the end", () => {
    const typing = typed("a", "a", "stop");
    expect(typing.finished).toBe(true);
    expect(typing.type("b")).toEqual([]);
    expect(typing.presses.at(-1)).toMatchObject({ cell: -1 });
    expect(typing.position).toBe(1);
  });
});

describe("word", () => {
  it("starts the word again, and only the first strike counts", () => {
    const typing = typed("il gatto", "il gax", "word");
    expect(typing.position).toBe(3);
    expect(marks(typing)).toBe("+++.....");
    // This time another letter goes wrong, but its first strike was right.
    for (const key of "gxgatto") typing.type(key);
    expect(marks(typing)).toBe("+++++o++");
    expect(slips(typing)).toBe("-----x--");
    expect(typing.finished).toBe(true);
  });

  it("gives back the cells that are free again, and no others", () => {
    const typing = typed("il gatto", "il ga", "word");
    expect(typing.type("x")).toEqual([4, 3]);
    expect(typing.type("x")).toEqual([]);
  });

  it("starts again also when the space is missing", () => {
    expect(typed("il gatto", "ilg", "word").position).toBe(0);
  });

  it("lets Backspace work inside the word only", () => {
    expect(typed("il gatto", "il ga<<<<", "word").position).toBe(3);
    expect(typed("il gatto", "il ga«", "word").position).toBe(3);
    expect(typed("il gatto", "il «", "word").position).toBe(3);
  });
});

describe("flow", () => {
  /** Every one of them is one mistake, on the letter that the last column marks. */
  it.each([
    ["a letter skipped", "il gatto dorme", "il gtto dorme", "++++x+++++++++"],
    ["a letter added", "il gatto dorme", "il gxatto dorme", "++++o+++++++++"],
    ["another letter", "il gatto dorme", "il gstto dorme", "++++x+++++++++"],
    ["two letters swapped", "il gatto dorme", "il gtato dorme", "++++x+++++++++"],
    ["one of a pair skipped", "il gatto dorme", "il gato dorme", "++++++x+++++++"],
    ["one too many in a pair", "il gatto dorme", "il gattto dorme", "+++++++o++++++"],
    ["the space skipped", "il gatto dorme", "ilgatto dorme", "++x+++++++++++"],
    ["the space twice", "il gatto dorme", "il  gatto dorme", "+++o++++++++++"],
    ["the space too early", "il gatto dorme", "ilg atto dorme", "++x+++++++++++"],
    ["a space inside the word", "il gatto dorme", "il ga tto dorme", "+++++o++++++++"],
    ["the last letter of a word missing", "il gatto dorme", "il gatt dorme", "+++++++x++++++"],
    ["a letter before the space", "il gatto dorme", "il gattox dorme", "++++++++o+++++"],
    ["a short word cut", "per te di me", "per t di me", "+++++x++++++"],
    ["a short word begun badly", "per te di me", "pr te di me", "+x++++++++++"],
    ["a repeated group: mamma", "la mamma va", "la mama va", "++++++x++++"],
    ["a repeated group: too long", "la mamma va", "la mammma va", "+++++++o+++"],
    ["a repeated word", "non non non so", "non on non so", "++++x+++++++++"],
    ["a repeated word cut", "non non non so", "no non non so", "++x+++++++++++"],
    ["the first letter", "il gatto", "l gatto", "x+++++++"],
    ["the last word, one skipped", "il gatto dorme", "il gatto dore", "++++++++++++x+"],
    ["the last word, one added", "il gatto dorme", "il gatto dorxme", "++++++++++++o+"],
    ["the last letter", "il gatto", "il gattp", "+++++++x"],
  ])("%s is one mistake", (_, text, keys, expected) => {
    const typing = typed(text, keys, "flow");
    expect(marks(typing)).toBe(expected);
    expect(typing.mistakes).toBe(1);
    expect(typing.finished).toBe(true);
  });

  it("counts the letters of a longer hole, and nothing after them", () => {
    expect(marks(typed("il gatto dorme", "il go dorme", "flow"))).toBe("++++xxx+++++++");
    expect(slips(typed("una banana gialla", "una bana gialla", "flow"))).toBe("--------xx-------");
  });

  it("tells which cells changed when it puts the text right", () => {
    const typing = typed("il gatto", "il gt", "flow");
    expect(marks(typing)).toBe("++++x...");
    expect(typing.type("t")).toEqual([5]);
    expect(typing.type("o")).toEqual([6, 7]);
    expect(typing.presses.slice(-3).map(({ cell, did }) => [cell, did])).toEqual([
      [5, "right"],
      [6, "right"],
      [7, "right"],
    ]);
  });

  it("waits after three wrong presses, and starts again with the right key", () => {
    const typing = typed("il gatto dorme", "kwzxjvb", "flow");
    expect(typing.position).toBe(3);
    expect(typing.presses.at(-1)?.did).toBe("held");
    expect(marks(typing)).toBe("xxxx..........");
    for (const key of "gatto dorme") typing.type(key);
    expect(marks(typing)).toBe("xxxo++++++++++");
  });

  it("finds whoever goes back to the beginning of the word while the ball waits", () => {
    const typing = typed("una barbabietola rossa", "una hsthsbarbabietola rossa", "flow");
    expect(typing.finished).toBe(true);
    expect(typing.mistakes).toBe(1);
  });

  it("does not run through the text under a hammering hand", () => {
    const random = randomFrom(3);
    const home = characters("asdfjklò   ");
    let reached = 0;
    for (let person = 0; person < 50; person++) {
      const typing = new Typing(textOf(random, 100), "flow");
      for (let press = 0; press < 300; press++) typing.type(pick(random, person % 2 ? home : KEYS));
      reached += typing.reached;
      expect(typing.reached).toBeLessThan(150);
    }
    expect(reached / 50).toBeLessThan(40);
    expect(typed("il gatto dorme", " ".repeat(50), "flow").position).toBeLessThan(4);
  });

  it("corrects with Backspace, and forgives the letters that were only out of place", () => {
    const typing = typed("il gatto dorme", "il gxa<<", "flow");
    expect(typing.position).toBe(4);
    for (const key of "atto dorme") typing.type(key);
    expect(marks(typing)).toBe("++++o+++++++++");
    expect(slips(typing)).toBe("----x---------");
  });

  it("does not go back before a realignment", () => {
    const typing = typed("il gatto dorme", "il gtto d<<<<<<<", "flow");
    expect(typing.position).toBe(8);
    expect(typing.erase()).toEqual([]);
    expect(typed("il gatto dorme", "il gtto d««", "flow").position).toBe(8);
  });

  it("erases a word with the spaces after it", () => {
    const typing = typed("il gatto  dorme", "il gatxo  ", "flow");
    expect(typing.eraseWord()).toEqual([9, 8, 7, 6, 5, 4, 3]);
    expect(typing.position).toBe(3);
    expect(typing.eraseWord()).toEqual([2, 1, 0]);
    expect(typing.eraseWord()).toEqual([]);
  });

  it("does not take a Backspace that did nothing for a letter", () => {
    // The space had settled the place, so the two Backspaces cannot go back.
    const typing = typed("di la non.", "dik << la non.", "flow");
    expect(marks(typing)).toBe("++o+++++++");
    expect(typing.finished).toBe(true);
  });

  it("forgives a letter once, not the mistakes made on it afterwards", () => {
    const typing = typed("la strada bella", "la sra<<txada<<<<rada", "flow");
    expect(slips(typing)).toBe("----xx---------");
  });

  it("stops waiting once the hand is back, however long the rubbish was", () => {
    for (const presses of [4, 23, 24, 25, 60]) {
      const keys = `il ${"x".repeat(presses)}to dorme bxne`;
      expect(marks(typed("il gatto dorme bene", keys, "flow"))).toBe("+++xxxo+++++++++x++");
    }
  });

  it("does not believe three letters that rubbish found far ahead", () => {
    const text = "la strada bella del mondo grande";
    // The "la " after the rubbish is the one of the beginning, not the end of "bella ".
    expect(typed(text, `la qwxqwxqwxqwxqwxqwx${text}`, "flow").mistakes).toBe(1);
  });

  it("finds whoever goes on without looking, however long they were lost", () => {
    const random = randomFrom(10);
    for (let person = 0; person < 500; person++) {
      const text = textOf(random, 40);
      const cells = characters(text);
      const typing = new Typing(text, "flow");
      const at = below(random, 60);
      const lost = 4 + below(random, 30);
      const rubbish = Array.from({ length: person % 2 ? lost : 0 }, () => pick(random, KEYS));
      for (const key of [...cells.slice(0, at), ...rubbish, ...cells.slice(at + lost)])
        typing.type(key);
      expect(typing.finished).toBe(true);
      // The letters lost, and those that it takes to be sure.
      expect(typing.mistakes).toBeLessThan(lost + 40);
    }
  });

  it("finds whoever starts the word again after some rubbish", () => {
    const random = randomFrom(9);
    let mistakes = 0;
    for (let person = 0; person < 500; person++) {
      const text = textOf(random, 20);
      const typing = new Typing(text, "flow");
      const cells = characters(text);
      for (const key of cells.slice(0, below(random, 60))) typing.type(key);
      for (let press = below(random, 40); press >= 0; press--) typing.type(pick(random, KEYS));
      const word = text.lastIndexOf(" ", typing.position - 1) + 1;
      for (const key of cells.slice(word)) typing.type(key);
      expect(typing.finished).toBe(true);
      expect(typing.mistakes).toBeLessThan(40);
      mistakes += typing.mistakes;
    }
    // Four of them are the rubbish itself.
    expect(mistakes / 500).toBeLessThan(4.2);
  });

  // The complaint that made us write it: 3 letters right out of 150.
  it("counts one slip as one mistake, wherever it falls", () => {
    const random = randomFrom(1);
    const counts = [0, 0, 0, 0, 0];
    const people = 1500;
    for (let person = 0; person < people; person++) {
      const text = textOf(random, 6 + below(random, 25));
      const typing = new Typing(text, "flow");
      for (const key of slip(random, text, SLIPS[person % SLIPS.length] ?? "skip"))
        typing.type(key);
      expect(typing.finished).toBe(true);
      expect(typing.mistakes).toBeLessThan(5);
      counts[typing.mistakes] = (counts[typing.mistakes] ?? 0) + 1;
    }
    expect((counts[1] ?? 0) / people).toBeGreaterThan(0.97);
  });
});

describe("glue", () => {
  const CODE = "if a:\n  b\n\n    c";

  it.each(["stop", "word", "flow"] as const)("skips the indentation of code in %s", (manner) => {
    const typing = typed(CODE, "if a:\nb\n\nc", manner, "\n");
    expect(typing.finished).toBe(true);
    expect(typing.mistakes).toBe(0);
    expect(marks(typing)).toBe("++++++..+++....+");
    expect(typing.reached).toBe(10);
  });

  it("jumps over the indentation at once, also at the beginning and going back", () => {
    expect(new Typing("  a", "stop", "\n").position).toBe(2);
    const typing = typed(CODE, "if a:\n", "flow", "\n");
    expect(typing.position).toBe(8);
    typing.erase();
    expect(typing.position).toBe(5);
  });

  it("wants Enter in code, and only there", () => {
    expect(typed("a\nb", "a b", "stop", "\n").position).toBe(1);
    expect(typed("a b", "a\n", "stop", "\n").position).toBe(1);
    expect(typed("a b", "a\nb", "stop").finished).toBe(true);
    expect(typed("a\nb", "a\nb", "stop").finished).toBe(true);
  });

  it("realigns at the end of a line of code", () => {
    const typing = typed("a = 1;\n  b = 2", "a = 1\nb = 2", "flow", "\n");
    expect(slips(typing)).toBe("-----x--------");
    expect(typing.finished).toBe(true);
  });

  it("only joins the words of the rain", () => {
    expect(new Typing("sole\nluna", "stop", "").cells.join("")).toBe("soleluna");
  });
});
