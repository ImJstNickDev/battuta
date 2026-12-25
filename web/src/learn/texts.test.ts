import { parts } from "virtual:content";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import codes from "../../../shared/vectors/codes.json";
import {
  loadAlone,
  loadCommon,
  loadCourse,
  loadEarly,
  loadLayout,
  loadNames,
  loadRare,
  loadSentences,
  sentenceKinds,
} from "./content";
import { courseFor } from "./keyboard";
import { skipOf } from "./path";
import { compose, paragraph, wrap } from "./lines";
import {
  bareNumbers,
  namesMet,
  numberPhrases,
  recordsAt,
  sentencePool,
  sentencesFor,
  vocabulary,
  wordPool,
} from "./pools";
import { diceOf, shuffled } from "./random";
import { Seen } from "./seen";
import { codeOf, sentencesIn } from "./sentences";
import { textForTest, textForWeek } from "./standalone";
import { smallCourse } from "./testing";
import { textFor, textForRepair, type TextRequest } from "./texts";
import { typable } from "./typable";
import type { Course, Layout, Stop, Text, Unit } from "./types";

/** Every sentence of a language, with the code that hides it. */
const sentencesOf = async (language: string) =>
  (await loadSentences(language, sentenceKinds(language))).map((one) =>
    Object.assign({ code: codeOf(one.text) }, one),
  );

const course = smallCourse("it");
let layout: Layout;

beforeAll(async () => {
  layout = await loadLayout("it-windows");
});

const ask = (unit: Unit, stop: Stop, more: Partial<TextRequest> = {}): TextRequest => ({
  course,
  unit,
  stop,
  layout,
  usual: 60,
  seed: 0,
  hidden: new Set(),
  slow: [],
  ...more,
});

const unitWith = (test: (unit: Unit) => boolean) => {
  const unit = course.units.find(test);
  if (!unit) throw new Error("The small course has no such unit");
  return unit;
};
const teaches = (keys: string) => unitWith((unit) => unit.keys.join("") === keys);
const wants = (source: string) => unitWith((unit) => unit.source === source);
const stopOf = (unit: Unit, kind: Stop["kind"]) => {
  const stop = unit.stops.find((one) => one.kind === kind);
  if (!stop) throw new Error(`No ${kind}`);
  return stop;
};
const unitIn = (of: Course, id: string) => {
  const unit = of.units.find((one) => one.id === id);
  if (!unit) throw new Error(`No ${id}`);
  return unit;
};
const make = (unit: Unit, kind: Stop["kind"], more: Partial<TextRequest> = {}) =>
  textFor(ask(unit, stopOf(unit, kind), more));

/** What one person types, a text after the other. */
async function inTurn(times: number, next: (seed: number, seen: Seen) => Promise<Text>) {
  const seen = new Seen();
  const texts: string[] = [];
  for (let seed = 0; seed < times; seed++) {
    const text = await next(seed, seen);
    seen.add(text);
    texts.push(joined(text));
  }
  return texts;
}

const joined = ({ lines, glue }: Text) => lines.join(glue);
/** Sources whose lines are typed as they are written in their file. */
const asWritten = ({ source }: Unit) => source?.startsWith("file:") ?? false;

const SPEEDS = [9, 130, 40, 420, 60];

/** Every stop of every unit, with speeds, seeds, slow pairs and old keys that change all the time. */
function* everyRequest(of = course, times = 2): Generator<TextRequest> {
  let turn = 0;
  for (const unit of of.units) {
    for (const stop of unit.stops) {
      for (let time = 0; time < times; time++) {
        const usual = SPEEDS[turn++ % SPEEDS.length] ?? 60;
        const slow = turn % 3 === 0 ? ["st", "la", "ch", "e "] : [];
        // Capitals count as their small letter.
        const old = new Set([...unit.known].map((key) => key.toLowerCase()));
        const due = turn % 2 === 0 ? shuffled(diceOf(`${turn}`), [...old]) : [];
        yield { ...ask(unit, stop, { usual, seed: turn, slow, due }), course: of };
      }
    }
  }
}

/** The rules that a text does not keep. */
function brokenBy(request: TextRequest, text: Text): string[] {
  const { unit, stop, usual, seed } = request;
  const { lines, glue } = text;
  const all = joined(text);
  const broken: string[] = [];
  const complain = (what: string) =>
    broken.push(`${unit.id} ${unit.source} ${stop.kind} ${usual} ${seed}: ${what}: ${all}`);

  const written = asWritten(unit) && glue === "\n";
  const lone = stop.kind === "rain" || stop.kind === "echo";
  const prose = !written && !lone;
  const keyboard = typable(request.layout);
  const wanted = Math.min(Math.max(usual * stop.minutes, 40), 1200);

  if (lines.length < 2 && !written) complain("less than two lines");
  // A line of words, then a sentence of two lines for each mark.
  const beginning = lines.slice(0, 7).join(" ").toLowerCase();
  for (const character of text.back ?? [])
    if (!beginning.includes(character)) complain(`says that it begins with "${character}"`);
  for (const character of all.replaceAll("\n", ""))
    if (character !== " " && !(unit.known.has(character) && keyboard.has(character)))
      complain(`"${character}" is not known yet`);
  // A greeting has a line of its own.
  const shortest = asWritten(unit) || stop.kind === "review" ? 1 : 26;
  if (prose && lines.some((line) => line.length < shortest || line.length > 44))
    complain("a line is too short or too long");
  if (!written && new Set(lines).size < lines.length) complain("the same line twice");
  if (all.length < 40 || all.length > 1200) complain(`${all.length} letters`);
  if (prose && (all.length < 53 || Math.abs(all.length - wanted) > Math.max(48, wanted / 5)))
    if (!asWritten(unit)) complain(`${all.length} letters instead of ${wanted}`);
  if (/ {2}|^ | $/u.test(all) && !written) complain("spaces");
  if (prose && !asWritten(unit) && /(?:^| )(\S+) \1(?: |$)/u.test(all))
    complain("the same word twice in a row");
  return broken;
}

/** How many words have `st`, when these pairs are the slow ones. */
const count = async (slow: readonly string[]) => {
  let found = 0;
  let words = 0;
  for (let seed = 0; seed < 10; seed++) {
    const text = joined(await make(wants("words:101-400"), "words", { seed, slow }));
    found += text.split(" ").filter((word) => word.includes("st")).length;
    words += text.split(" ").length;
  }
  return found / words;
};

describe("textFor", () => {
  it("keeps every rule, at every stop, at any speed", async () => {
    const broken: string[] = [];
    for (const request of everyRequest()) broken.push(...brokenBy(request, await textFor(request)));
    expect(broken).toEqual([]);
  });

  it.each([
    ["it", "it-windows", []],
    ["en", "us", []],
    // Without a ring finger, with one hand, with one finger.
    ["it", "it-windows", [1]],
    ["it", "it-windows", [0, 1, 2, 3]],
    ["en", "us", [6, 7, 8, 9]],
    ["en", "us", [0, 1, 2, 4, 5, 6, 7, 8, 9]],
  ])(
    "keeps them in the course that people take: %s, %s, without %j",
    async (language, keyboard, out) => {
      const own = await loadLayout(keyboard, out);
      const real = courseFor(await loadCourse(language), own);
      const everything = [...real.units, ...real.branches.flatMap((branch) => branch.units)];
      // The other texts do not ask who strikes what.
      const units = out.length
        ? everything.filter(
            ({ kind, source = "" }) => kind === "drill" || /finger|hand/u.test(source),
          )
        : everything;
      const broken: string[] = [];
      for (const asked of everyRequest({ ...real, units }, 1)) {
        const request = { ...asked, course: real, layout: own };
        broken.push(...brokenBy(request, await textFor(request)));
      }
      expect(broken).toEqual([]);
    },
    30_000,
  );

  it.each(["words", "review"] as const)(
    "begins with what was not typed for long, when the text has none of it: %s",
    async (kind) => {
      const unit = unitWith(
        ({ known, source = "" }) => /^words:|^sentences:/u.test(source) && known.has("7"),
      );
      const typed = (due: readonly string[], usual = 200) =>
        textFor(ask(unit, { id: "it.old.1", kind, minutes: 1 }, { due, usual }));
      const before = joined(await typed([]));
      const rare = ["ù", "7", "k", "w", "x"].filter((key) => !before.includes(key));
      expect(rare.length).toBeGreaterThan(0);
      const { lines, back = [] } = await typed(["e", ...rare]);
      expect(back).toEqual(rare.slice(0, 3));
      for (const key of back) expect(lines.slice(0, 2).join(" ").toLowerCase()).toContain(key);
      expect(Math.abs(lines.join(" ").length - before.length)).toBeLessThan(40);
      // One line would be most of a short text: it has room for one of them.
      const short = await typed(rare, 60);
      expect(short.back).toEqual(rare.slice(0, 1));
      expect(short.lines[0]?.toLowerCase()).toContain(rare[0]);
      expect(joined(short).length - joined(await typed([], 60)).length).toBeLessThan(20);
    },
  );

  it.each([
    ["it", "it-windows"],
    ["en", "us"],
    // Its home row has a letter that no word of this language needs.
    ["en", "it-windows"],
  ])("can bring back all that is known, all along the path: %s, %s", async (language, keyboard) => {
    const own = await loadLayout(keyboard);
    const real = courseFor(await loadCourse(language), own);
    const lost: string[] = [];
    // While the letters are taught nothing real has a `j` in Italian, nor a `;` in English.
    // The shortest texts have the least by themselves, but half of a short review has no room.
    for (const [index, unit] of real.units.toReversed().entries()) {
      if (index % 3 !== 0) continue;
      const [kind, usual] = index % 2 === 0 ? (["words", 40] as const) : (["review", 200] as const);
      for (const key of new Set([...unit.known].map((one) => one.toLowerCase()))) {
        const asked = ask(unit, { id: `${unit.id}.old`, kind, minutes: 1 }, { usual, due: [key] });
        const text = await textFor({ ...asked, course: real, layout: own });
        if (!joined(text).toLowerCase().includes(key)) lost.push(`${unit.id} ${kind}: ${key}`);
      }
    }
    expect(lost).toEqual([]);
  });

  it("gives the same text to the same request, and three texts in three times", async () => {
    for (const unit of course.units) {
      // Half of the stops each time: every kind meets half of the sources.
      for (const stop of unit.stops.filter((_, index) => (index + unit.number) % 2 === 0)) {
        const texts = await inTurn(3, (seed, seen) => textFor(ask(unit, stop, { seed, seen })));
        expect(new Set(texts).size, `${unit.id} ${stop.kind}`).toBe(3);
        const [one, again] = await Promise.all(
          [1, 1].map((seed) => textFor(ask(unit, stop, { seed }))),
        );
        expect(again).toEqual(one);
      }
    }
  });

  it("moves on whatever the numbers of stops and of records are", async () => {
    const base = wants("file:code/python.txt#16-30");
    for (const source of ["file:code/python.txt#1-15", "file:languages/it/branches/long.txt#1-5"])
      for (let stops = 2; stops <= 13; stops++) {
        const unit = { ...base, source, stops: base.stops.slice(-stops) };
        const texts = await inTurn(3, (seed, seen) =>
          make(unit, "challenge", { seed, seen, usual: 25 }),
        );
        expect(new Set(texts).size, `${source} ${stops}`).toBe(3);
      }
  });

  it("works out only once what somebody can type", async () => {
    // Every text would wait for it otherwise. A clock would fail here whenever the computer is busy.
    let times = 0;
    class Counted extends Set<string> {
      override [Symbol.iterator]() {
        times++;
        return super[Symbol.iterator]();
      }
    }
    const unit = wants("sentences:all");
    const known = new Counted(unit.known);
    times = 0;
    for (let seed = 0; seed < 5; seed++) await make({ ...unit, known }, "hard", { seed });
    expect(times).toBe(1);
    const { known: allowed } = unit;
    const eyes = { language: "it", allowed, keyboard: allowed, hidden: new Set<string>() };
    expect(await sentencesFor(eyes)).toBe(await sentencesFor({ ...eyes, hidden: new Set() }));
    expect(await vocabulary(eyes)).toBe(await vocabulary(eyes));
  });

  it("asks only for the new keys in `keys`, and shows them at once", async () => {
    for (const keys of ["fj", "ei", "47"]) {
      const text = await make(teaches(keys), "keys");
      expect(new Set(joined(text).replaceAll(" ", ""))).toEqual(new Set(keys));
      for (const group of joined(text).split(" ")) expect(group).toMatch(/^.{2,5}$/u);
      expect(text.fresh).toBe(keys);
    }
  });

  it("puts a key that is alone among letters, or one finger would strike it for two minutes", async () => {
    for (const key of ["a"]) {
      const text = joined(await make(teaches(key), "keys")).replaceAll(" ", "");
      const mine = Array.from(text).filter((one) => one === key).length / text.length;
      expect(mine, text).toBeGreaterThan(0.25);
      expect(mine, text).toBeLessThan(0.7);
    }
  });

  it("puts marks only after words that can stand there", async () => {
    const alone = new Set(await loadAlone("it"));
    for (const kind of ["mix", "rain", "beat"] as const)
      for (let seed = 0; seed < 3; seed++) {
        const words = (await make(teaches("?!"), kind, { seed })).lines.join(" ").split(" ");
        const marked = words.filter((word) => /[?!]$/u.test(word));
        expect(marked.length, kind).toBeGreaterThan(words.length / 4);
        for (const word of marked) expect(alone).toContain(word.slice(0, -1));
      }
  });

  it("puts marks where a text has them, and never alone", async () => {
    const english = await loadCourse("en");
    const us = await loadLayout("us");
    const look = {
      "en.apostrophe": /^[a-z]{1,2}'[a-z]{1,2}$/u,
      "en.questions": /^[a-z]{1,3}[?!]$/u,
      "en.quotes": /^"[a-z]{1,3}"$/u,
      "en.brackets": /^\([a-z]{1,3}\)$/u,
      "en.dates": /^\d{1,2}[/:]\d{1,2}$/u,
      "en.prices": /^(?:\$\d{1,2}|\d{1,3}%)$/u,
    };
    for (const [id, group] of Object.entries(look)) {
      const unit = unitIn(english, id);
      const request = ask(unit, stopOf(unit, "keys"), { course: english, layout: us });
      for (const one of joined(await textFor(request)).split(" ")) expect(one).toMatch(group);
    }
  });

  it("gives a movement the words that have it", async () => {
    const english = await loadCourse("en");
    const us = await loadLayout("us");
    const share = async (id: string, test: RegExp) => {
      const unit = unitIn(english, id);
      const request = ask(unit, stopOf(unit, "words"), { course: english, layout: us, usual: 200 });
      const words = joined(await textFor(request)).split(" ");
      return words.filter((word) => test.test(word)).length / words.length;
    };
    expect(await share("en.top-hands", /we|er|re|t[re]|op|po|u[pi]|ou/u)).toBeGreaterThan(0.6);
    expect(await share("en.bottom-hands", /va|ca|ab|ba|ze|on|no|[io]m|mo/u)).toBeGreaterThan(0.6);
  });

  it("goes back in a review to what nobody has typed for weeks", async () => {
    const english = await loadCourse("en");
    const us = await loadLayout("us");
    const text = async (id: string, seed: number) => {
      const unit = unitIn(english, id);
      const stop = stopOf(unit, "review");
      return joined(await textFor(ask(unit, stop, { course: english, layout: us, seed })));
    };
    for (let seed = 0; seed < 3; seed++) {
      expect(await text("en.facts", seed)).toMatch(/\(/u);
      expect(await text("en.proverbs", seed)).toMatch(/-/u);
      // Not "61% cocoa, Practice makes perfect."
      expect(await text("en.sprints", seed)).toMatch(/\d[^\d,]* \p{Lu}\D*$/u);
      // The hundred most common words, reviewed there, have neither.
      expect(await text("en.same-finger", seed)).toMatch(/[qz]/u);
    }
    // It goes back to `fj dk sl`: words for both hands, and not "slip", "slice" and "slide".
    expect((await text("en.x", 0)).match(/sl/gu)?.length ?? 0).toBeLessThan(4);
  });

  it("does not say the same few words to whoever has slow pairs", async () => {
    const english = await loadCourse("en");
    const more = {
      course: english,
      layout: await loadLayout("us"),
      usual: 150,
    };
    for (const id of ["en.people", "en.common-400"]) {
      const unit = unitIn(english, id);
      const slow = ["be", "ol", "ce", "ny"];
      const typed: string[] = [];
      for (let seed = 0; seed < 6; seed++)
        typed.push(...joined(await make(unit, "words", { ...more, seed, slow })).split(" "));
      const times = Map.groupBy(typed, String);
      const ten = Array.from(times.values(), ({ length }) => length).toSorted((a, b) => b - a);
      const share = ten.slice(0, 10).reduce((sum, one) => sum + one, 0) / typed.length;
      expect(share, id).toBeLessThan(0.25);
    }
  });

  it("calls silent only the letters that are", async () => {
    const english = await loadCourse("en");
    const unit = unitIn(english, "en.silent");
    const us = await loadLayout("us");
    const all = typable(us);
    const reader = {
      language: "en",
      layout: us,
      hidden: new Set<string>(),
      slow: [],
    };
    const { main } = await wordPool({ ...reader, unit, allowed: all, keyboard: all }, diceOf("s"));
    expect(main).toEqual(expect.arrayContaining(["know", "light", "though", "talk", "folk"]));
    for (const word of ["polka", "enough", "rough", "darkness"]) expect(main).not.toContain(word);
  });

  it("makes one letter in four new in `mix`", async () => {
    for (const unit of course.units.filter(({ keys }) => keys.length > 0)) {
      for (let seed = 0; seed < 5; seed++) {
        const letters = joined(await make(unit, "mix", { seed })).replaceAll(" ", "");
        const fresh = Array.from(letters).filter((letter) => unit.keys.includes(letter));
        // Every word has a mark: more would be the shortest words again and again.
        const keys = unit.keys.join("");
        const least = /[\p{L}\d]/u.test(keys) && !keys.includes("-") ? 0.24 : 0.15;
        expect(fresh.length / letters.length, `${unit.id} ${letters}`).toBeGreaterThan(least);
      }
    }
  });

  it("gives each new key its part of `mix`", async () => {
    // Few Italian words have an x: one word in eight is as much as they can fill.
    for (const keys of ["x.", "c,"])
      for (let seed = 0; seed < 5; seed++) {
        const words = joined(await make(teaches(keys), "mix", { seed })).split(" ");
        for (const key of keys)
          expect(
            words.filter((word) => word.includes(key)).length / words.length,
            `${key} ${words.join(" ")}`,
          ).toBeGreaterThan(0.12);
      }
  });

  it("teaches the apostrophe with words that have one", async () => {
    for (let seed = 0; seed < 5; seed++)
      expect(joined(await make(teaches("'"), "mix", { seed }))).not.toMatch(/(?:^| )'/u);
  });

  it("writes real words as soon as there are three", async () => {
    const words = new Set(
      (await Promise.all([loadCommon("it"), loadRare("it"), loadEarly("it")])).flat(),
    );
    for (const keys of ["a", "gh", "ei", "wo", "vm", "bn"])
      for (const kind of ["mix", "words", "rain", "echo", "sprint", "challenge"] as const) {
        const unit = teaches(keys);
        if (kind === "challenge" && keys !== "a") continue;
        const { lines } = await make(unit, kind);
        const strange = lines.flatMap((line) => line.split(" ")).filter((word) => !words.has(word));
        expect(strange, `${keys} ${kind}`).toEqual([]);
      }
  });

  it("leaves out the new keys in `review`", async () => {
    for (const keys of ["dk", "ei", "vm", "àèéìòù"]) {
      const text = joined(await make(teaches(keys), "review", { seed: 3 }));
      expect(Array.from(text).filter((letter) => keys.includes(letter))).toEqual([]);
    }
  });

  it("gives whoever types code nothing but code", async () => {
    const real = await loadCourse("it");
    const usual = 100;
    const code = new Set(["file:code/javascript.txt#1-15", "file:code/terminal.tsv#1-39"]);
    for (const unit of real.branches.flatMap(({ units }) => units)) {
      if (!code.has(unit.source ?? "")) continue;
      const { records } = await recordsAt(unit.source?.slice(5) ?? "");
      const source = records.flatMap(({ lines }) => lines).join("\n");
      for (const stop of unit.stops) {
        const text = await textFor(ask(unit, stop, { course: real, usual }));
        const strange = text.lines
          .join(" ")
          .split(/\s+/u)
          .filter((piece) => /\p{L}/u.test(piece) && !source.includes(piece));
        if (!["keys", "text", "challenge", "review"].includes(stop.kind))
          expect(`${stop.id}: ${strange.join()}`).toBe(`${stop.id}: `);
      }
      const review = unit.stops.find(({ kind }) => kind === "review");
      if (review) expect((await textFor(ask(unit, review, { course: real }))).glue).toBe("\n");
    }
  });

  it("shows new signs in the groups where they are met", async () => {
    const real = await loadCourse("it");
    const units = real.branches.flatMap((branch) => branch.units);
    for (const unit of units.filter(
      ({ id }) => id.startsWith("it.code.") && id.endsWith(".symbols"),
    )) {
      const text = joined(await make(unit, "keys", { usual: 200 }));
      for (const sign of unit.keys) expect(text, unit.id).toContain(sign);
      // Nobody writes these, in any language.
      expect(` ${text} `, unit.id).not.toMatch(/ (?:,+|\.\.|;+|''|:{3,}) /u);
      // The digits are the farthest keys, and they are not what this unit teaches.
      expect(text, unit.id).not.toMatch(/\d/u);
    }
    const text = joined(
      await make(unitIn({ ...real, units }, "it.code.javascript.symbols"), "keys"),
    );
    expect(text).toMatch(/ \{\} \{\}\{\} \{\} /u);
    expect(text).toContain(" body: ");
  });

  it("leaves an empty line between two pieces of a program, and none between two commands", async () => {
    const real = await loadCourse("it");
    const units = real.branches.flatMap((branch) => branch.units);
    const linesFor = async (id: string, usual: number) =>
      (await make(unitIn({ ...real, units }, id), "text", { usual })).lines;
    for (const usual of [20, 60, 100, 200, 300]) {
      const lines = await linesFor("it.code.python.simple", usual);
      expect(lines.join("\n")).not.toMatch(/^\n|\n\n\n|\n$/u);
      // Two pieces begin at the margin: without an empty line they would look like one.
      if (usual > 100) expect(lines).toContain("");
      expect(await linesFor("it.terminal.files", usual)).not.toContain("");
    }
  });

  it("reviews in a branch of code what came before, not the new signs", async () => {
    const real = courseFor(await loadCourse("it"), layout);
    for (const { units } of real.branches.filter(({ id }) => id.startsWith("it.code.")))
      for (const unit of units.slice(1))
        for (const stop of unit.stops.filter(({ kind }) => kind === "review")) {
          const { lines, glue } = await textFor({ ...ask(unit, stop), course: real });
          expect(glue, unit.id).toBe("\n");
          for (const key of unit.keys) expect(lines.join("")).not.toContain(key);
        }
  });

  it("starts with the words that everybody knows", async () => {
    const early = await loadEarly("it");
    const common = (await loadCommon("it")).filter((word) => early.includes(word));
    expect(early.slice(0, common.length)).toEqual(common);
  });

  it("does not say a sentence twice, not even inside a longer one", async () => {
    for (const source of ['marks::;"()-', "sentences:all"])
      for (let seed = 0; seed < 20; seed++) {
        const text = joined(await make(wants(source), "sentences", { seed, usual: 400 }));
        const said = text
          .toLowerCase()
          .split(/[.!?;:"()]+| - /u)
          .map((one) => one.trim());
        const long = said.filter((one) => one.split(" ").length > 4);
        expect(
          long.filter((one, at) => long.indexOf(one) !== at),
          text,
        ).toEqual([]);
      }
  });

  it("gives what the source asks for", async () => {
    const share = async (source: string, kind: Stop["kind"], test: RegExp) => {
      const words = joined(await make(wants(source), kind, { usual: 200 })).split(" ");
      return words.filter((word) => test.test(word)).length / words.length;
    };
    expect(await share("words:doubles", "words", /(\p{L})\1/u)).toBeGreaterThan(0.6);
    expect(await share("words:with:ch,gh", "words", /[cg]h/u)).toBeGreaterThan(0.6);
    expect(await share("words:long", "words", /.{9}/u)).toBeGreaterThan(0.6);
    expect(await share("words:with:à,è,é,ì,ò,ù", "words", /[àèéìòù]/u)).toBeGreaterThan(0.6);
    expect(await share("words:apostrophe", "words", /'/u)).toBeGreaterThan(0.6);
    expect(await share("words:capitals", "words", /^\p{Lu}/u)).toBeGreaterThan(0.6);
    expect(await share("words:names", "words", /^\p{Lu}/u)).toBeGreaterThan(0.6);
    expect(
      await share("words:one-hand", "words", /^(?:[qwertasdfgzxcvb]+|[yuiophjklònm]+)$/u),
    ).toBeGreaterThan(0.6);
    expect(await share("digits:47", "sentences", /\d/u)).toBeGreaterThan(0.25);
    expect(joined(await make(wants("digits:prices"), "sentences"))).toMatch(/%/u);
    const common = new Set((await loadCommon("it")).slice(0, 100));
    for (const word of joined(await make(wants("words:1-100"), "words")).split(" "))
      expect(common).toContain(word);
  });

  it("keeps the lines of code, and says what a command does", async () => {
    const code = await make(wants("file:code/python.txt#16-30"), "text");
    expect(code.glue).toBe("\n");
    expect(code.lines.some((line) => line.startsWith("    "))).toBe(true);
    const commands = await make(wants("file:code/terminal.tsv#1-39"), "text");
    expect(commands.notes).toHaveLength(commands.lines.length);
    expect(commands.notes?.[0]?.["it"]).toMatch(/\p{L}{3}/u);
  });

  it("asks for a hundred words in another order in the challenge", async () => {
    const unit = wants("words:1-100");
    const begins = async (stop: Stop) => joined(await textFor(ask(unit, stop))).slice(0, 40);
    const stops = [stopOf(unit, "words"), stopOf(unit, "challenge"), skipOf(unit)];
    expect(new Set(await Promise.all(stops.map(begins))).size).toBe(3);
  });

  it("begins a letter at its beginning, and the next one after its signature", async () => {
    const address = "languages/it/branches/office.txt#1-11";
    const { records } = await recordsAt(address);
    const letters = records.map(({ lines }) => lines.join(" "));
    const unit = { ...wants("file:languages/it/branches/long.txt#1-5"), source: `file:${address}` };
    for (const usual of [350, 520]) {
      const text = joined(await make(unit, "text", { usual }));
      const whole = letters.filter((letter) => text.includes(letter));
      expect(whole.length, text).toBeGreaterThan(0);
      expect(whole.join(" ").length, text).toBe(text.length);
    }
  });

  it("leaves out what is hidden: a sentence from its list, and a letter whole", async () => {
    const story = wants("file:languages/it/branches/long.txt#1-5");
    const all = async (address: string, away: readonly string[] = []) => {
      const unit = { ...story, source: `file:${address}` };
      const hidden = new Set(away.map(codeOf));
      return (await inTurn(12, (seed) => make(unit, "text", { seed, hidden }))).join(" ");
    };
    const places = "languages/it/branches/names.txt#1-1";
    const cities = (await recordsAt(places)).records[0]?.lines ?? [];
    expect(await all(places)).toContain(cities[1]);
    const left = await all(places, cities.slice(1, 2));
    expect(left).not.toContain(cities[1]);
    expect(left).toContain(cities[2]);

    const office = "languages/it/branches/office.txt#1-4";
    const [first] = (await recordsAt(office)).records;
    const letter = first?.lines ?? [];
    expect(await all(office)).toContain(letter[1]);
    const others = await all(office, [letter.join("\n")]);
    expect(letter.filter((line) => line.length > 20 && others.includes(line))).toEqual([]);
  });

  it("goes on with a letter where somebody has left it, down to the signature", async () => {
    const address = "languages/it/branches/office.txt#1-11";
    const { records } = await recordsAt(address);
    const unit = { ...wants("file:languages/it/branches/long.txt#1-5"), source: `file:${address}` };
    for (const usual of [40, 80, 130]) {
      const texts = await inTurn(12, (seed, seen) => make(unit, "text", { usual, seed, seen }));
      const all = texts.join(" ");
      const met = records.filter(({ lines }) => all.includes(lines[1] ?? ""));
      const ended = met.filter(({ lines }) => all.includes(lines.join(" ")));
      // No sentence comes twice before the first letter comes back.
      const back = texts.indexOf(texts[0] ?? "", 1);
      const round = texts.slice(0, back < 0 ? texts.length : back).join(" ");
      const sentences = records.flatMap(({ lines }) => lines.flatMap(sentencesIn));
      expect(sentences.filter((one) => round.split(one).length > 2)).toEqual([]);
      // Only the last one can still be open.
      expect(met.length - ended.length, all).toBeLessThan(2);
      expect(ended.length).toBeGreaterThan(0);
    }
  });

  it("gives a sentence without a full stop a line of its own", async () => {
    const early = (await loadSentences("en", ["early"])).map(({ text }) => text);
    const english = await loadCourse("en");
    let found = 0;
    for (const unit of english.units.slice(0, 24))
      for (const stop of unit.stops.filter(({ kind }) => kind === "sentences")) {
        const { lines } = await textFor({ ...ask(unit, stop, { usual: 350 }), course: english });
        const text = lines.join(" ");
        if (text.includes(".")) continue;
        for (const one of early.filter((sentence) => ` ${text} `.includes(` ${sentence} `))) {
          expect(lines).toContain(one);
          found++;
        }
      }
    expect(found).toBeGreaterThan(20);
  });

  it("does not give the short commands every time", async () => {
    const unit = wants("file:code/terminal.tsv#1-39");
    const texts = await inTurn(2, (seed, seen) => make(unit, "text", { usual: 50, seed, seen }));
    const [first = "", second = ""] = texts;
    expect(second.split("\n").filter((line) => first.split("\n").includes(line))).toEqual([]);
  });

  it("gives a paragraph a line of its own, as a greeting has", async () => {
    const unit = {
      ...wants("file:languages/it/branches/long.txt#1-5"),
      source: "file:languages/it/branches/office.txt#1-1",
    };
    const { lines } = await make(unit, "text", { usual: 400 });
    expect(lines[0]).toBe("Buongiorno Carla,");
    expect(lines.at(-1)).toBe("Riccardo");
  });

  it("gives alone only words that mean something alone", async () => {
    const unit = wants("file:languages/it/branches/names.txt#1-9");
    const all = new Set<string>();
    for (let seed = 0; seed < 8; seed++)
      for (const word of (await make(unit, "rain", { seed, usual: 400 })).lines) all.add(word);
    expect(all).toContain("Cracovia");
    // The first word of a sentence, half a name.
    for (const word of ["Da", "Il", "York", "Kuala"]) expect(all).not.toContain(word);
    // "All'alba" is one word.
    for (const word of ["all", "dell", "nell", "un'"]) expect(all).not.toContain(word);
  });

  it("asks for names that everybody knows, where the language has a list of them", async () => {
    const real = courseFor(await loadCourse("it"), layout);
    const names = new Set(await loadNames("it"));
    for (let seed = 0; seed < 5; seed++) {
      const unit = unitIn(real, "it.people");
      const stop = stopOf(unit, "words");
      const words = joined(await textFor({ ...ask(unit, stop, { seed }), course: real }));
      for (const word of words.split(" ")) if (/^\p{Lu}/u.test(word)) expect(names).toContain(word);
    }
  });

  it("knows a name from a word that has a capital only once", async () => {
    const allowed = new Set(typable(layout));
    const english = await namesMet({ language: "en", allowed });
    expect(english).toEqual(expect.arrayContaining(["Sun", "Earth", "London"]));
    for (const word of ["Street", "Chicken", "Isle", "Lady", "St"])
      expect(english).not.toContain(word);
    const italian = await namesMet({ language: "it", allowed });
    expect(italian).toEqual(expect.arrayContaining(["Terra", "Roma"]));
    for (const word of ["Mare", "Mezzo", "Dolce"]) expect(italian).not.toContain(word);
  });

  it("leaves the sentences of the first row when there are better ones", async () => {
    const eyes = { language: "it", layout, hidden: new Set<string>(), slow: [] };
    const unit = wants("sentences:early");
    const some = async (keys: string) => {
      const allowed = new Set(keys);
      const reader = { ...eyes, unit: { ...unit, keys: [] }, allowed, keyboard: allowed };
      return (await sentencePool(reader, diceOf("e"))).main;
    };
    expect(await some("asdfghjklò ")).toContain("la saga da gala fa la gag");
    const later = await some("asdfghjklòqwertyuiopvmc,x. ");
    expect(later).not.toContain("la saga da gala fa la gag.");
    // A comma that is needed is there, and the sentence has waited for it.
    expect(later).toContain("rema tu, io guardo la riva.");
    expect((await some("asdfghjklòqwertyuiopvm ")).join()).not.toContain("rema tu");
  });

  it("makes up no words with a hyphen", async () => {
    const real = new Set(await loadEarly("it"));
    for (const [keys, kinds] of [["z-", ["mix", "words", "rain"]]] as const)
      for (const kind of kinds)
        for (let seed = 0; seed < 4; seed++)
          for (const word of (await make(teaches(keys), kind, { seed })).lines.join(" ").split(" "))
            if (/\p{L}-\p{L}/u.test(word)) expect(real).toContain(word);
  });

  it("keeps the challenge for what the unit has not shown", async () => {
    for (const source of ["sentences:all", "file:languages/it/branches/long.txt#1-5"]) {
      const unit = wants(source);
      const shown = new Set<string>();
      for (const kind of ["sentences", "text"] as const)
        for (let seed = 0; seed < 10; seed++)
          for (const line of (await make(unit, kind, { seed })).lines) shown.add(line);
      for (let seed = 0; seed < 5; seed++)
        for (const line of (await make(unit, "challenge", { seed })).lines)
          expect(shown).not.toContain(line);
    }
  });

  it("brings the slow pairs more often, without letting them fill the text", async () => {
    expect(await count(["st"])).toBeGreaterThan(2 * (await count([])));
    expect(await count(["st"])).toBeLessThan(0.65);
  });

  it("begins with the sentences that nobody has typed yet", async () => {
    const seen = new Seen();
    const met = new Set<string>();
    let again = 0;
    const unit = wants("sentences:all");
    for (let time = 0; time < 30; time++) {
      // Other units take from the same sentences: the seed alone would know nothing of them.
      const text = await make(unit, "sentences", { seed: 0, usual: 200, seen });
      seen.add(text);
      for (const one of sentencesIn(joined(text))) {
        if (met.has(one)) again++;
        met.add(one);
      }
    }
    expect(met.size).toBeGreaterThan(300);
    // Two of them can begin with the same words.
    expect(again).toBeLessThan(5);
  });

  it("shows all the words of a list before one comes back", async () => {
    const unit = wants("words:101-400");
    const wanted = new Set((await loadCommon("it")).slice(100, 400));
    const typed: string[] = [];
    for (let seed = 0; seed < 5; seed++)
      typed.push(...joined(await make(unit, "words", { seed, usual: 150 })).split(" "));
    const mine = typed.filter((word) => wanted.has(word));
    expect(mine.length).toBeGreaterThan(200);
    expect(new Set(mine).size).toBeGreaterThan(0.75 * Math.min(mine.length, 200));
  });

  it("does not give a short list again in the same order", async () => {
    const real = courseFor(await loadCourse("it"), layout);
    const unit = unitIn(real, "it.common-100");
    const pairs = async (seed: number) => {
      const stop = stopOf(unit, "words");
      const words = joined(await textFor({ ...ask(unit, stop, { seed }), course: real })).split(
        " ",
      );
      return words.slice(1).map((word, at) => `${words[at]} ${word}`);
    };
    const first = new Set(await pairs(0));
    const again = (await pairs(1)).filter((pair) => first.has(pair));
    expect(again.length).toBeLessThan(5);
  });

  it("never leaves two accents of the same finger alone for two minutes", async () => {
    const real = courseFor(await loadCourse("it"), layout);
    for (const id of ["it.e-accents", "it.a-u-accents", "it.i-o-accents"]) {
      const unit = unitIn(real, id);
      const text = joined(await textFor({ ...ask(unit, stopOf(unit, "keys")), course: real }));
      const mine = Array.from(text.replaceAll(" ", ""), (key) => (unit.keys.includes(key) ? 1 : 0));
      const share = mine.reduce<number>((sum, one) => sum + one, 0) / mine.length;
      expect(share, text).toBeGreaterThan(0.33);
      expect(share, text).toBeLessThan(0.7);
    }
  });

  it("gives marks to many words, not to the shortest ones again and again", async () => {
    const real = courseFor(await loadCourse("it"), layout);
    for (const id of ["it.stop-comma", "it.questions", "it.colons", "it.dates"]) {
      const unit = unitIn(real, id);
      const text = joined(await textFor({ ...ask(unit, stopOf(unit, "mix")), course: real }));
      const words = text.split(" ");
      expect(new Set(words).size, text).toBeGreaterThan(0.8 * words.length);
    }
  });

  it("puts the euro beside its number where single words are asked for", async () => {
    const real = courseFor(await loadCourse("it"), layout);
    const unit = unitIn(real, "it.prices");
    for (const kind of ["mix", "echo"] as const) {
      const { lines } = await textFor({ ...ask(unit, stopOf(unit, kind)), course: real });
      expect(lines.join(" ").match(/\d€/gu)?.length ?? 0).toBeGreaterThan(3);
      expect(lines.join(" ")).toMatch(/\d%/u);
    }
  });

  it("keeps to the marks of a unit in the stops that have no sentences", async () => {
    const real = courseFor(await loadCourse("it"), layout);
    for (const [id, marks] of [
      ["it.dialogues", /["?!]/u],
      ["it.accent-sentences", /[èéàùìò']/u],
    ] as const) {
      const unit = unitIn(real, id);
      for (const kind of ["words", "rain"] as const) {
        const { lines } = await textFor({ ...ask(unit, stopOf(unit, kind)), course: real });
        const words = lines.join(" ").split(" ");
        const having = words.filter((word) => marks.test(word));
        expect(having.length, lines.join(" ")).toBeGreaterThan(words.length / 3);
      }
    }
  });

  it("gives the two halves of a review lines of their own", async () => {
    const real = courseFor(await loadCourse("it"), layout);
    // Numbers first, then sentences: "11/07/20, La lampada è accesa" was one phrase.
    const unit = unitIn(real, "it.sprints");
    for (let seed = 0; seed < 5; seed++) {
      const text = await textFor({ ...ask(unit, stopOf(unit, "review"), { seed }), course: real });
      for (const line of text.lines) expect(line).not.toMatch(/\d, \p{Lu}/u);
    }
  });

  it("does not say the same phrase with other numbers in one text", async () => {
    const real = courseFor(await loadCourse("it"), layout);
    for (const id of ["it.dates", "it.prices", "it.d10"])
      for (const kind of ["sentences", "challenge"] as const)
        for (let seed = 0; seed < 5; seed++) {
          const unit = unitIn(real, id);
          const request = { ...ask(unit, stopOf(unit, kind), { seed }), course: real };
          const said = joined(await textFor(request)).split(/, (?!posto|\d+ euro)/u);
          const forms = said.map((phrase) => phrase.replaceAll(/\d+/gu, "0"));
          expect(forms.length - new Set(forms).size, said.join()).toBeLessThan(2);
        }
  });

  it("goes on using the letters that hardly any word has", async () => {
    const real = courseFor(await loadCourse("it"), layout);
    let text = "";
    for (const unit of real.units.slice(24, 40))
      for (const stop of unit.stops.filter(({ kind }) => kind === "review"))
        text += joined(await textFor({ ...ask(unit, stop), course: real }));
    for (const letter of "jkwxy") expect(text.split(letter).length, letter).toBeGreaterThan(3);
  });

  it("has words of other lengths in the beats of units that follow one another", async () => {
    const real = courseFor(await loadCourse("it"), layout);
    const lengths = new Set<number>();
    for (const id of ["it.ei", "it.qp", "it.top-hands"]) {
      const unit = unitIn(real, id);
      const text = joined(await textFor({ ...ask(unit, stopOf(unit, "beat")), course: real }));
      lengths.add(text.split(" ")[0]?.length ?? 0);
    }
    expect(lengths.size).toBeGreaterThan(1);
    const long = unitIn(real, "it.longer");
    const words = new Set([...(await loadCommon("it")), ...(await loadRare("it"))]);
    const text = joined(await textFor({ ...ask(long, stopOf(long, "beat")), course: real }));
    for (const word of text.split(" ")) expect(words).toContain(word);
  });

  it("gives the signs of a language and its first pieces other snippets", async () => {
    const real = courseFor(await loadCourse("it"), layout);
    for (const { units } of real.branches.filter(({ id }) => id.startsWith("it.code."))) {
      const [signs, simple] = units;
      if (!signs || !simple) throw new Error("no units");
      const seen = new Seen();
      const texts: string[] = [];
      for (const unit of [signs, simple])
        for (const stop of unit.stops.filter(
          ({ kind }) => kind === "text" || kind === "challenge",
        )) {
          const text = await textFor({ ...ask(unit, stop, { seen }), course: real });
          seen.add(text);
          texts.push(joined(text));
        }
      expect(new Set(texts).size, signs.id).toBe(texts.length);
    }
  });

  it("has other texts for every stop where the keyboard lacks the accents", async () => {
    const own = await loadLayout("us");
    const real = courseFor(await loadCourse("it"), own);
    const units = real.branches.flatMap((branch) => branch.units);
    const all: string[] = [];
    for (const unit of units.filter(({ source }) => source?.startsWith("file:languages/"))) {
      const seen = new Seen();
      const texts: string[] = [];
      for (const stop of unit.stops.filter(({ kind }) => kind === "text" || kind === "challenge")) {
        const text = await textFor({ ...ask(unit, stop, { seen }), course: real, layout: own });
        seen.add(text);
        texts.push(joined(text));
      }
      expect(new Set(texts).size, unit.id).toBe(texts.length);
      all.push(...texts);
    }
    expect(all.join(" ").match(/\p{L}'(?!\p{L})/gu)?.length).toBeGreaterThan(50);
  });

  it("makes all the slow pairs of somebody more frequent, not only one of them", async () => {
    const real = courseFor(await loadCourse("it"), layout);
    const slow = ["re", "al", "to", "er", "la", "ta", "ar", "te"];
    for (const id of ["it.qp", "it.ty", "it.common-400", "it.everyday"])
      for (const kind of ["words", "sentences"] as const) {
        const unit = unitIn(real, id);
        const stop = unit.stops.find((one) => one.kind === kind);
        if (!stop) continue;
        const having = async (pairs: readonly string[]) => {
          let text = "";
          for (let seed = 0; seed < 12; seed++)
            text += joined(
              await textFor({ ...ask(unit, stop, { seed, slow: pairs }), course: real }),
            );
          return (text.match(/re|al|to|er|la|ta|ar|te/gu)?.length ?? 0) / text.length;
        };
        expect(await having(slow), `${id} ${kind}`).toBeGreaterThan(1.1 * (await having([])));
      }
  });

  it("brings back in a review the new keys that went wrong", async () => {
    const real = courseFor(await loadCourse("it"), layout);
    const unit = unitIn(real, "it.c");
    const [bad] = unit.stops;
    if (!bad) throw new Error("no stop");
    const stop: Stop = { id: `${bad.id}.review`, kind: "review", minutes: 2 };
    let text = "";
    for (let seed = 0; seed < 6; seed++)
      text += joined(
        await textFor({
          ...ask(unit, stop, { slow: ["ce", "ic"], seed }),
          course: real,
        }),
      );
    expect(text.match(/ce|ic/gu)?.length).toBeGreaterThan(text.length / 25);
  });

  it("never shows a hidden sentence", async () => {
    const all = await sentencesOf("it");
    const proverbs = all.filter(({ kind }) => kind === "facts");
    const kept = new Set(proverbs.slice(0, 40).map(({ code }) => code));
    const hidden = new Set(all.map(({ code }) => code).filter((code) => !kept.has(code)));
    const unit = wants("sentences:facts");
    for (let seed = 0; seed < 5; seed++) {
      const text = joined(await make(unit, "text", { seed, hidden }));
      const shown = proverbs.filter((sentence) => text.includes(sentence.text));
      expect(shown.length).toBeGreaterThan(0);
      for (const { code } of shown) expect(hidden).not.toContain(code);
    }
  });

  it("works for English on an American keyboard", async () => {
    const broken: string[] = [];
    layout = await loadLayout("us");
    for (const request of everyRequest(smallCourse("en"), 1)) {
      const text = joined(await textFor(request));
      // Without its capital, "I" is a mistake: only the first sentences are written that way.
      if (/(?:^| )i(?: |'|$)/u.test(text) && request.unit.known.has("I"))
        broken.push(`${request.unit.id} ${request.stop.kind}: ${text}`);
      const strange = Array.from(text).filter(
        (character) => !/\s/u.test(character) && !request.unit.known.has(character),
      );
      if (text.length < 26 || strange.length > 0) broken.push(`${request.unit.id}: ${text}`);
    }
    layout = await loadLayout("it-windows");
    expect(broken).toEqual([]);
  });
});

/** Another copy of the modules, that has loaded nothing yet, and what it asks for. */
const anew = async () => {
  vi.resetModules();
  const fresh = await import("./texts");
  const { parts: all }: { parts: Record<string, () => Promise<{ default: any }>> } =
    await import("virtual:content");
  const asked: string[] = [];
  let online = true;
  for (const [name, load] of Object.entries(all))
    all[name] = () => {
      asked.push(name);
      return online ? load() : Promise.reject(new Error("offline"));
    };
  return { ...fresh, asked, connect: (on: boolean) => (online = on) };
};

describe("what is downloaded", () => {
  afterEach(() => vi.resetModules());

  it("is only the early words in the first lesson, and never the long lists on the first row", async () => {
    const { textFor: write, asked } = await anew();
    for (const stop of teaches("fj").stops) await write(ask(teaches("fj"), stop));
    expect(asked).toEqual(["languages/it/early"]);
    for (const unit of course.units.slice(0, 7))
      for (const stop of unit.stops) await write(ask(unit, stop));
    expect(asked).toEqual(["languages/it/early", "languages/it/sentences/early"]);
  });

  it.each(["words:apostrophe", "sentences:facts", "words:101-400"])(
    "is asked for again after it failed: %s",
    async (source) => {
      const { textFor: write, connect } = await anew();
      const request = ask(wants(source), stopOf(wants(source), "challenge"));
      connect(false);
      await expect(write(request)).rejects.toThrow("offline");
      connect(true);
      expect((await write(request)).lines.length).toBeGreaterThan(1);
    },
  );
});

describe("a language with little in it", () => {
  const files: Record<string, unknown> = {
    "languages/xx/early": "la\nsala\nfalda",
    "languages/xx/words": Array.from(
      { length: 40 },
      (_, at) => `${"abcdefgh"[at % 8]}o${"lmnrst"[at % 6]}a`,
    ).join("\n"),
    "languages/xx/words-rare": "",
  };
  const everything = parts as Record<string, () => Promise<{ default: any }>>;
  beforeAll(() => {
    for (const [name, content] of Object.entries(files))
      everything[name] = () => Promise.resolve({ default: content });
  });

  it("has a text for every stop, without holes", async () => {
    const { units: all, ...rest } = smallCourse("xx");
    const units = all.filter(({ source }) => !source?.includes("languages/"));
    const small = { ...rest, units };
    for (const unit of units)
      for (const stop of unit.stops) {
        const { lines, glue } = await textFor({ ...ask(unit, stop), course: small });
        expect(lines.length, `${unit.id} ${stop.kind}`).toBeGreaterThan(1);
        if (glue !== "\n") for (const line of lines) expect(line).toMatch(/^\S+(?: \S+)*$/u);
      }
  });

  it("has a week, a speed test and an exercise too", async () => {
    const hidden = new Set<string>();
    const test = { language: "xx", layout, hidden, seed: 0 };
    const texts = [
      await textForWeek("xx", "2026-W52"),
      await textForTest({ ...test, of: "sentences", length: { seconds: 30 } }),
      await textForTest({ ...test, of: "sentences", length: { words: 25 } }),
    ];
    for (const { lines } of texts) expect(lines.length).toBeGreaterThan(1);
  });
});

describe("texts that belong to no stop", () => {
  it("gives everybody the same week, and another one the week after", async () => {
    const week = await textForWeek("it", "2026-W52");
    expect(await textForWeek("it", "2026-W52")).toEqual(week);
    expect(await textForWeek("it", "2026-W53")).not.toEqual(week);
    for (let number = 1; number <= 52; number++) {
      const text = joined(await textForWeek("it", `2027-W${number}`));
      expect(text.length).toBeGreaterThan(530);
      expect(text.length).toBeLessThanOrEqual(600);
      expect(text).toMatch(/[\p{Lu}.]/u);
    }
  });

  it("saves a streak with ten varied minutes", async () => {
    for (const unit of [teaches("fj"), teaches("ei"), teaches("vm"), wants("sentences:all")]) {
      const { seed, usual, hidden } = { seed: 5, usual: 80, hidden: new Set<string>() };
      const slow = ["st", "er"];
      const text = await textForRepair({ course, unit, layout, usual, seed, hidden, slow });
      expect(joined(text).length).toBeGreaterThan(640);
      expect(joined(text).length).toBeLessThan(960);
      expect(new Set(text.lines).size).toBe(text.lines.length);
      for (const letter of joined(text))
        expect(letter === " " || unit.known.has(letter)).toBe(true);
    }
  });

  it("lasts ten minutes for a beginner too", async () => {
    const more = { course, layout, hidden: new Set<string>(), slow: [], seed: 0 };
    const text = joined(await textForRepair({ ...more, unit: teaches("vm"), usual: 15 }));
    expect(text.length).toBeGreaterThan(120);
    expect(text.length).toBeLessThan(180);
  });

  it("goes on when every sentence is hidden", async () => {
    const hidden = new Set((await sentencesOf("it")).map(({ code }) => code));
    expect((await textForWeek("it", "2026-W52", hidden)).lines.length).toBeGreaterThan(1);
    const week = joined(await textForWeek("it", "2026-W52"));
    const first = (await sentencesOf("it")).find(({ text }) => week.startsWith(text));
    const without = joined(await textForWeek("it", "2026-W52", new Set([first?.code ?? ""])));
    expect(without.startsWith(week.slice((first?.text.length ?? 0) + 1, 200))).toBe(true);
    const test = { language: "it", layout, hidden, seed: 0, of: "sentences" } as const;
    expect((await textForTest({ ...test, length: { seconds: 15 } })).lines.length).toBeGreaterThan(
      1,
    );
  });

  it("is long enough for the time of a speed test, or has the words asked for", async () => {
    const hidden = new Set<string>();
    for (const of of ["words", "sentences"] as const) {
      const minute = { language: "it", layout, of, hidden, seed: 1, length: { seconds: 60 } };
      expect(joined(await textForTest(minute)).length).toBeGreaterThan(1000);
      for (const words of [10, 25, 50, 100])
        for (let seed = 0; seed < 10; seed++) {
          const text = await textForTest({ ...minute, seed, length: { words } });
          expect(joined(text).split(" ")).toHaveLength(words);
        }
    }
  });
});

describe("sentences", () => {
  it("keep the reserve of the official tests for them alone", async () => {
    for (const language of ["it", "en"]) {
      const reserve = (await loadSentences(language, ["exam"])).map(({ text }) => text);
      expect(reserve.length).toBeGreaterThanOrEqual(600);
      const others = new Set((await loadSentences(language)).map(({ text }) => text));
      expect(reserve.filter((text) => others.has(text))).toEqual([]);
    }
  });

  it("have the codes that the server gives them", () => {
    expect(codes.length).toBeGreaterThan(4);
    for (const { text, code } of codes) expect(codeOf(text)).toBe(code);
  });

  it("call nobody by name in small letters", async () => {
    const all = await loadSentences("en");
    const names = new Set(
      all.flatMap(({ text }) => text.match(/(?<=\p{Ll} )\p{Lu}\p{Ll}+/gu) ?? []),
    );
    const small = new Set(
      all.filter(({ text }) => !/\p{Lu}/u.test(text)).flatMap(({ text }) => text.split(/[ ,]+/u)),
    );
    const wrong = Array.from(names, (name) => name.toLowerCase()).filter((name) => small.has(name));
    // A month, and a verb.
    expect(wrong.filter((name) => name !== "may" && name !== "march")).toEqual([]);
  });

  it("have a code each, in every language", async () => {
    const all = (await Promise.all(["it", "en"].map(sentencesOf))).flat();
    expect(all.length).toBeGreaterThan(3000);
    expect(new Set(all.map(({ code }) => code)).size).toBe(all.length);
    expect(all.map(({ kind }) => kind)).toEqual(
      expect.arrayContaining(["absurd", "everyday", "facts", "proverbs", "early", "exam"]),
    );
  });
});

const wrapped = (text: string) => wrap(text.split(" ")).lines;

describe("lines", () => {
  it("of a paragraph are full, and a short one is cut where the voice stops", () => {
    expect(
      paragraph("Il bidello collauda lo scivolo, lo scolaro gli tiene pure le ciabatte."),
    ).toEqual(["Il bidello collauda lo scivolo,", "lo scolaro gli tiene pure le ciabatte."]);
    expect(paragraph("Buongiorno Carla,")).toEqual(["Buongiorno Carla,"]);
    // The full stop of "St." is no pause.
    expect(paragraph("A red train climbs from Tirano to St. Moritz.")[0]).not.toMatch(/St\.$/u);
  });

  it("keep a sign with its word", () => {
    expect(
      wrapped("Il conto della cena con gli amici era 146,44 € e nessuno di noi aveva soldi"),
    ).toEqual(["Il conto della cena con gli amici era", "146,44 € e nessuno di noi aveva soldi"]);
    for (const text of [
      "La nave dei pinguini - quella con le vele rosse - parte da sola - e senza fretta",
      "- Hai visto passare il mio gatto grigio? - No, signora. - Allora era un cuscino.",
    ])
      for (const line of wrapped(text)) {
        expect(line).not.toMatch(/^- (?!No|Hai|Allora)/u);
        expect(line).not.toMatch(/[.?] -$/u);
      }
  });

  it("keep a sign with its number when a comma follows", () => {
    const text = "18 messaggi non letti, il pranzo fisso a 20 €, 15% di cacao, 12 tazze";
    for (const line of wrapped(text)) expect(line).not.toMatch(/^€/u);
  });

  it("end with the last sentence, not with one word that fills what is left", () => {
    const sentences = ["il ladro ha perso le pile proprio qui", "ho perso la gara di riposo"];
    expect(compose([...sentences, "lupo"].values(), 70)).toEqual(sentences);
  });
});

describe("numbers", () => {
  it("make no sentence of a date alone, and no days that go backwards", async () => {
    const digits = unitWith(({ source }) => source === "digits:prices");
    for (let seed = 0; seed < 12; seed++) {
      const text = joined(
        await textFor(ask(digits, { ...stopOf(digits, "mix"), kind: "hard" }, { seed })),
      );
      expect(text).not.toMatch(/\d\. /u);
    }
    for (const language of ["it", "en"]) {
      const every = { language, allowed: typable(layout), keyboard: typable(layout) };
      for (const phrase of await numberPhrases(every, "dates", diceOf(language))) {
        const [, one, two] = /^(?:dal|from) (\d+\/\d+) (?:al|to) (\d+\/\d+)/u.exec(phrase) ?? [];
        if (!one || !two) continue;
        const [a = 0, b = 0, c = 0, d = 0] = `${one}/${two}`.split("/").map(Number);
        expect(language === "it" ? b * 31 + a < d * 31 + c : a * 31 + b < c * 31 + d, phrase).toBe(
          true,
        );
      }
    }
  });

  it("have the article that is said before them", async () => {
    const all = new Set("abcdefghijklmnopqrstuvwxyzàèéìòùV'0123456789,:/-€% ");
    const eyes = { language: "it", allowed: all, keyboard: all };
    for (const what of ["dates", "prices", "digits"]) {
      const some = await numberPhrases(
        eyes,
        what === "digits" ? "0123456789" : what,
        diceOf("articles"),
      );
      expect(some.length).toBeGreaterThan(20);
      // "L'8 marzo", "l'11 novembre", and one of something is not many.
      expect(some.filter((text) => /\b(?:il|dal|al|del) (?:8|11|8\d)\b/u.test(text))).toEqual([]);
      expect(some.filter((text) => /\b1 (?:gradi|gatti|giorni|litri|euro)\b/u.test(text))).toEqual(
        [],
      );
    }
  });

  it("can do without phrases, for a language that has none", () => {
    const numbers = bareNumbers("47", new Set("1247"), diceOf("numbers"));
    expect(numbers.every((number) => /^[1247]{2,5}$/u.test(number))).toBe(true);
  });
});
