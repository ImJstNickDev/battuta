import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Event } from "../model";
import { readCourse } from "./course";
import { courseFor } from "./keyboard";
import { pathOf } from "./path";
import type { Course, Unit } from "./types";

const read = (path: string) =>
  JSON.parse(readFileSync(new URL(`../../../content/${path}`, import.meta.url), "utf8"));
const courseOf = (language: string) => readCourse(read(`languages/${language}/course.json`));
const on = (course: Course, layout: string) => courseFor(course, read(`layouts/${layout}.json`));
const find = (course: Course, id: string): Unit => {
  const unit = [...course.units, ...course.branches.flatMap(({ units }) => units)].find(
    (one) => one.id === id,
  );
  if (!unit) throw new Error(`no ${id}`);
  return unit;
};

const start = (unit: string): Event => ({
  id: unit,
  at: 1,
  day: "2026-12-25",
  kind: "start",
  data: { language: "it", unit },
});

const ITALIAN = courseOf("it");
const ENGLISH = courseOf("en");

describe("readCourse", () => {
  it("tells every unit what has been met before it", () => {
    expect(find(ITALIAN, "it.sl").known).toEqual(new Set("fjdksl"));
    expect(find(ITALIAN, "it.three-rows").known).toEqual(new Set("abcdefghijklmnopqrstuvwxyzò,.-"));
    // A branch starts from everything, and adds its own.
    const { known } = find(ITALIAN, "it.code.rust.simple");
    for (const key of "èQ7|{") expect(known.has(key)).toBe(true);
    expect(find(ITALIAN, "it.office.messages").known.has("{")).toBe(false);
  });

  it("takes a branch that has only a book", () => {
    const file = read("languages/it/course.json");
    const branches = [{ id: "it.book", names: { en: "Book" }, reason: { en: "Why" }, book: "one" }];
    expect(readCourse({ ...file, branches }).branches).toMatchObject([{ book: "one", units: [] }]);
  });

  it("counts units along the path, and along each branch", () => {
    expect(ITALIAN.units.map(({ number }) => number)).toEqual(
      ITALIAN.units.map((_, index) => index + 1),
    );
    expect(find(ITALIAN, "it.office.notices").number).toBe(2);
  });

  it("puts a hard stop after the last challenge of a section", () => {
    for (const { id, units } of ITALIAN.sections) {
      const hard = units.flatMap(({ stops }) => stops).filter(({ kind }) => kind === "hard");
      expect(hard).toEqual([{ id, kind: "hard", minutes: 4, needed: 95 }]);
      expect(
        units
          .at(-1)
          ?.stops.slice(-2)
          .map(({ kind }) => kind),
      ).toEqual(["challenge", "hard"]);
    }
  });
});

describe("courseFor", () => {
  it("changes nothing on the keyboards of the language", () => {
    for (const layout of ["it-windows", "it-linux", "it-mac"])
      expect(on(ITALIAN, layout)).toEqual(ITALIAN);
    for (const layout of ["us", "us-mac", "uk-windows", "us-intl-windows"])
      expect(on(ENGLISH, layout)).toEqual(ENGLISH);
  });

  it("teaches the keys where the fingers go", () => {
    const italian = on(ITALIAN, "us-mac");
    const little = find(italian, "it.little");
    expect(little.keys).toEqual(["a", ";"]);
    expect(little.names).toEqual({ en: "A and ;", it: "A e ;" });
    expect(find(italian, "it.hands").drill).toEqual(["asdf", "jkl;", "fdsa", ";lkj"]);
    expect(find(italian, "it.z").keys).toEqual(["z", "/"]);
    // With Option a Mac has the accents too, and that is where they are taught.
    expect(find(italian, "it.common-100").known.has("ò")).toBe(false);
    expect(find(italian, "it.i-o-accents")).toMatchObject({ keys: ["ì", "ò"] });
    expect(find(italian, "it.accented").known.has("ò")).toBe(true);
    expect(find(italian, "it.hyphens").keys).toEqual(["-"]);

    const english = on(ENGLISH, "it-windows");
    expect(find(english, "en.little").names["it"]).toBe("A e Ò");
    expect(find(english, "en.z").keys).toEqual(["z", "-"]);
    expect(find(english, "en.colons").keys).toEqual([":", ";"]);
    expect(english.units).toHaveLength(ENGLISH.units.length);
  });

  it("calls the units about hands otherwise for whoever has one", () => {
    const keyboard = read("layouts/it-windows.json");
    const own = courseFor(ITALIAN, { ...keyboard, out: [0, 1, 2, 3] });
    const capitals = find(own, "it.right-capitals");
    expect(capitals.names["it"]).toBe("Maiuscole a destra");
    expect(capitals.reason?.["it"]).toBe("Premi prima Maiusc, poi la lettera.");
    expect(find(own, "it.typing.hands").names["it"]).toBe("Un lato alla volta");
    const name = /\b(?:mano|mani|gli indici|mignoli)\b/iu;
    for (const { id, names, reason } of [...own.units, ...own.branches.flatMap((b) => b.units)])
      expect(`${names["it"]} ${reason?.["it"]}`, id).not.toMatch(name);
    expect(courseFor(ITALIAN, { ...keyboard, out: [1] })).toEqual(ITALIAN);
  });

  it("asks nobody for a letter that the keyboard does not have", () => {
    const bare = on(ITALIAN, "us");
    const left = ITALIAN.units.filter(({ id }) => !bare.units.some((unit) => unit.id === id));
    expect(left.map(({ id }) => id)).toEqual([
      "it.e-accents",
      "it.a-u-accents",
      "it.i-o-accents",
      "it.accented",
    ]);
    expect(bare.units.at(-1)?.number).toBe(66);
    // Whoever was put there goes on from the next one, not from the first key.
    expect(pathOf(bare, [], [start("it.a-u-accents")]).unit.id).toBe("it.apostrophe");
    expect(pathOf(bare, [], [start("it.accented")]).unit.id).toBe("it.accent-sentences");
    expect(bare.sections.flatMap(({ units }) => units)).toEqual(bare.units);
    // The British keyboard of Windows has é, and nothing else.
    const british = find(on(ITALIAN, "uk-windows"), "it.e-accents");
    expect([british.keys, british.names["it"]]).toEqual([["é"], "É"]);
    // Its accents become apostrophes there, and its name says so.
    expect(find(bare, "it.accent-sentences").names["it"]).toBe("Frasi con gli apostrofi");
  });
});
