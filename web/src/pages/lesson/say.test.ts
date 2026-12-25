import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import type { Layout } from "../../learn/types";
import { overwriteGetLocale } from "../../paraglide/runtime";
import { directions, lineOf, nameOf, oneByOne, spelled } from "./say";

const layout = (id: string): Layout =>
  JSON.parse(
    readFileSync(new URL(`../../../../content/layouts/${id}.json`, import.meta.url), "utf8"),
  );
const italian = layout("it-linux");

beforeAll(() => overwriteGetLocale(() => "it"));

describe("what is said of a key", () => {
  it("names it as in a sentence", () => {
    expect(["s", "S", " ", "\n", "4", ",", "{", "è", ""].map(nameOf)).toEqual([
      "la s",
      "la S maiuscola",
      "lo spazio",
      "Invio",
      "il 4",
      "la virgola",
      "il segno {",
      "la è",
      "un altro tasto",
    ]);
  });

  it("tells the finger and the way from where it rests", () => {
    expect(directions(italian, "f")).toBe("f: indice sinistro, riga centrale.");
    expect(directions(italian, " ")).toBe("lo spazio: pollice.");
    expect(directions(italian, "8", true)).toBe("l’8: medio destro, sul tastierino.");
    expect(directions(italian, "0", true)).toBe("lo 0: pollice, sul tastierino.");
    expect(directions(italian, "t")).toBe(
      "t: indice sinistro, una riga sopra, un tasto più a destra.",
    );
    expect(directions(italian, "N")).toBe(
      "la N maiuscola: tieni premuto Maiusc con il mignolo sinistro, indice destro, una riga sotto, un tasto più a sinistra.",
    );
    expect(directions(italian, "@")).toBe(
      "il segno @: tieni premuto AltGr con il pollice destro, mignolo destro, riga centrale.",
    );
  });

  it("calls the key of the third character as that keyboard does", () => {
    expect(directions(layout("it-mac"), "[")).toMatch(/^il segno \[: tieni premuto Opzione con/u);
  });

  it("says both presses of a dead key", () => {
    expect(directions(layout("us-intl-windows"), "ò")).toMatch(/, poi .*anulare destro/u);
    expect(directions(italian, "字")).toBe("");
  });

  it("says what one hand has to press before", () => {
    const right = { ...italian, out: [0, 1, 2, 3] };
    expect(directions(right, "s")).toBe("s: indice destro, 2 tasti più a sinistra.");
    expect(directions(right, "N")).toBe(
      "la N maiuscola: Maiusc, poi anulare destro, una riga sotto.",
    );
    expect(["n", "N", "?", ";", "@", "È"].map((key) => oneByOne(right, key))).toEqual([
      "",
      "Maiusc, poi N",
      "Maiusc, poi l’apostrofo",
      "Maiusc, poi la virgola",
      "AltGr, poi Ò",
      "AltGr, poi Ù, poi Maiusc, poi E",
    ]);
    // With two hands somebody holds it.
    expect(oneByOne({ ...italian, out: [1] }, "N")).toBe("");
    expect(directions({ ...italian, out: [0] }, "N")).toContain("con l’anulare sinistro");
  });

  it("spells what nobody can read", () => {
    expect([spelled("fjf"), spelled("casa"), spelled("è")]).toEqual(["f j f", "casa", "è"]);
    // Vowels that Italian does not have, and an alphabet without consonants of ours.
    expect([spelled("tåg"), spelled("был")]).toEqual(["tåg", "был"]);
  });

  it("reads a line as it is, and spells its groups", () => {
    expect(lineOf("fjf jfj ffj")).toBe("f j f, j f j, f f j.");
    expect(lineOf("È nel 1998, e il gatto dorme.")).toBe("È nel 1998, e il gatto dorme.");
    // The key that comes after it is another sentence.
    expect(lineOf('"dal" "mia"')).toBe('"dal" "mia".');
    expect(lineOf("if (x > 3) {")).toBe("if (x > 3) {");
  });
});
