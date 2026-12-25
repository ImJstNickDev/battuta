/** Checks the path of a language: its ids, its recipes, and that every unit has enough to type. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type CourseFile, firstLate, readCourse } from "../web/src/learn/course.ts";
import { canType, chordsFor, fingerOf, sideOf } from "../web/src/learn/layouts.ts";
import type { Course, Layout, Names, Section, Unit } from "../web/src/learn/types.ts";

const ROOT = process.env.BATTUTA_CONTENT ?? "content";
/** The app shows it where a name is missing in the language of the interface. */
const FALLBACK = "en";
const GAMES = new Set(["rain", "echo", "beat"]);
/** What a recipe can ask for. JSON has no types, and a word written wrongly would go unnoticed. */
const STEPS = new Set(
  "keys mix combos words sentences text review sprint rain echo beat challenge".split(" "),
);
/** Different words and sentences below which a unit would repeat itself. */
const ENOUGH = { words: 20, sentences: 20 };
/** Records that a keyboard can lack in a unit: Italian Windows has no backtick. */
const MOST_MISSING = 5;
/** Fingers that somebody may not use: every one of them, no thumbs, a whole hand, all but one. */
const WITHOUT: readonly (readonly number[])[] = [
  ...Array.from({ length: 10 }, (_, finger) => [finger]),
  [4, 5],
  [0, 1, 2, 3],
  [6, 7, 8, 9],
  [0, 1, 2, 6, 7, 8, 9],
];
/** Three official tests in a row, without a sentence that comes twice. */
const RESERVE = 170;

const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
const rowsOf = (path: string) => read(path).trimEnd().split("\n");
const firsts = (path: string) => rowsOf(path).map((row) => row.split("\t", 1)[0] ?? "");
const madeOf = (text: string, known: ReadonlySet<string>) =>
  Array.from(text).every((character) => known.has(character));

function recordsOf(path: string): string[] {
  // The first row names the columns.
  if (path.endsWith(".tsv")) return firsts(path).slice(1);
  return read(path)
    .split(/^# .*\n/mu)
    .slice(1);
}

interface Language {
  readonly letters: string;
  readonly marks: string;
  /** The keyboards made for it: they can type everything that its course teaches. */
  readonly keyboards: readonly string[];
}

/** What there is to type in a language, besides the longer texts. */
interface Stock {
  readonly common: readonly string[];
  readonly words: readonly string[];
  readonly sentences: ReadonlyMap<string, readonly string[]>;
  /** How many are kept for the official tests. */
  readonly reserve: number;
  /** Words found inside the sentences: they have capitals and apostrophes. */
  readonly inside: readonly string[];
}

function stockOf(code: string): Stock {
  const folder = `languages/${code}`;
  const common = firsts(`${folder}/words.tsv`);
  const sentences = new Map<string, string[]>();
  let reserve = 0;
  for (const file of readdirSync(join(ROOT, folder, "sentences")).toSorted()) {
    if (!file.endsWith(".tsv")) continue;
    const kind = file.replace(/(?:-.*)?\.tsv$/u, "");
    const texts = firsts(`${folder}/sentences/${file}`);
    if (kind === "exam") {
      // Nobody meets them on the path.
      reserve += texts.length;
      continue;
    }
    sentences.set(kind, [...(sentences.get(kind) ?? []), ...texts]);
  }
  const names = `${folder}/branches/names.txt`;
  const texts = [...sentences.values()].flat();
  if (existsSync(join(ROOT, names))) texts.push(read(names));
  const inside = new Set(texts.join("\n").match(/(?<=\p{L},? )\p{L}[\p{L}']*/gu));
  return {
    common,
    words: [...new Set([...common, ...firsts(`${folder}/early.tsv`)])],
    sentences,
    reserve,
    inside: [...inside],
  };
}

const keyOf = (layout: Layout, letter: string) => chordsFor(layout, letter).at(-1)?.code ?? "Space";
const fingerOn = (layout: Layout, letter: string) => fingerOf(layout, keyOf(layout, letter));
const sideOn = (layout: Layout, letter: string) => sideOf(keyOf(layout, letter));

/** The words that a source gives, or nothing when it is written wrongly. */
function wordsFrom(
  detail: string,
  { common, words, inside }: Stock,
  layout: Layout,
): readonly string[] | undefined {
  const [, from, to] = /^(\d+)-(\d+)$/u.exec(detail) ?? [];
  if (from) return Number(to) <= common.length ? common.slice(Number(from) - 1, Number(to)) : [];
  if (detail.startsWith("with:")) {
    const groups = detail.slice(5).split(",");
    return words.filter((word) => groups.some((group) => ` ${word} `.includes(group)));
  }
  const tests: Record<string, (word: string) => boolean> = {
    early: () => true,
    long: (word) => word.length >= 9,
    doubles: (word) => /(.)\1/u.test(word),
    capitals: (word) => word.length > 2,
    "one-hand": (word) =>
      word.length > 3 && new Set(Array.from(word, (letter) => sideOn(layout, letter))).size === 1,
    "same-finger": (word) =>
      Array.from(word).some(
        (letter, index) =>
          index > 0 &&
          letter !== word[index - 1] &&
          fingerOn(layout, letter) === fingerOn(layout, word[index - 1] ?? ""),
      ),
  };
  if (detail === "apostrophe") return [...words, ...inside].filter((word) => word.includes("'"));
  if (detail === "names") return inside.filter((word) => /^\p{Lu}\p{Ll}/u.test(word));
  const test = tests[detail];
  return test && words.filter(test);
}

/** A sentence as somebody types it who does not know every character yet. */
function eased(sentence: string, known: ReadonlySet<string>): string {
  const [first = ""] = sentence;
  const lower = known.has(first) ? sentence : first.toLowerCase() + sentence.slice(1);
  return known.has(".") ? lower : lower.replace(/[.!]$/u, "");
}

/** Which characters keep some texts away from a unit, the ones of most texts first. */
function untaught(texts: readonly string[], known: ReadonlySet<string>): string {
  const counts = new Map<string, number>();
  for (const text of texts)
    for (const character of new Set(text))
      if (!known.has(character)) counts.set(character, (counts.get(character) ?? 0) + 1);
  const most = [...counts].toSorted(([, a], [, b]) => b - a).slice(0, 12);
  return most.length > 0 ? `, not taught yet: ${most.map(([one]) => one).join(" ")}` : "";
}

/** `file:code/rust.txt#1-15` */
function fileIn(source: string | undefined) {
  const [, path = "", from, to] = /^file:([^#]+)#(\d+)-(\d+)$/u.exec(source ?? "") ?? [];
  return path ? { path, from: Number(from), to: Number(to) } : undefined;
}

export function checkCourse(path: string): { problems: string[]; report: string } {
  const problems: string[] = [];
  const complain = (where: string, what: string): void => {
    problems.push(`${ROOT}/${path}: ${where}: ${what}`);
  };
  const file: CourseFile = JSON.parse(read(path));
  const course = readCourse(file);
  const { language, sections, units, branches } = course;
  const { letters, marks, keyboards }: Language = JSON.parse(
    read(`languages/${language}/language.json`),
  );
  const stock = stockOf(language);
  if (stock.reserve > 0 && stock.reserve < RESERVE)
    complain(language, `${stock.reserve} sentences for the tests: ${RESERVE} at least, or none`);
  const layouts = keyboards.map((id): Layout => JSON.parse(read(`layouts/${id}.json`)));

  const [usual] = layouts;
  if (!usual) return { problems: [`${ROOT}/${path}: no keyboard in language.json`], report: "" };

  const everything = `${letters}${marks}0123456789`;
  for (const layout of layouts)
    for (const character of everything)
      if (!canType(layout, character))
        complain(language, `${layout.id} cannot type "${character}"`);

  const ids = new Set<string>();
  const checkId = (id: string) => {
    // The ids of units, sections and branches stand in the same places: `skip:it.home`.
    if (ids.has(id)) complain(id, "this id is there twice");
    ids.add(id);
    if (!id.startsWith(`${language}.`) || !/^[a-z]+(?:\.[a-z\d]+(?:-[a-z\d]+)*)+$/u.test(id))
      complain(id, "not an id");
  };
  // English is enough. Whoever begins another language of the interface goes on to the end.
  const locales = new Set([FALLBACK, ...Object.keys(file.sections[0]?.names ?? {})]);
  const checkNames = (where: string, names: Names) => {
    for (const locale of locales)
      if (!names[locale]?.trim()) complain(where, `no name in "${locale}"`);
  };

  /** The words and the sentences of the unit that has the fewest, for each section. */
  const fewest = new Map<string, { words: number; sentences: number }>();
  /** Records that each file has given so far. */
  const given = new Map<string, number[]>();

  const checkUnit = (unit: Unit, place: number | undefined): void => {
    const {
      id,
      names,
      without,
      reason,
      alone,
      keys,
      drill,
      source = "words:early",
      stops,
      kind,
    } = unit;
    const known = new Set([...unit.known, " ", "\n"]);
    checkId(id);
    checkNames(id, names);
    if (without) checkNames(`${id}, without`, without);
    if (reason) checkNames(`${id}, reason`, reason);
    if (alone) checkNames(`${id}, alone`, alone.names);
    if (alone?.reason) checkNames(`${id}, alone, reason`, alone.reason);

    const kinds = stops.map((stop) => stop.kind).filter((one) => one !== "hard");
    if (kinds.length < 7 || kinds.length > 11) complain(id, `${kinds.length} stops`);
    if (kinds.indexOf("challenge") !== kinds.length - 1) complain(id, "no challenge at the end");
    if (!kinds.some((one) => GAMES.has(one))) complain(id, "no game");
    if (kinds.some((one, index) => one === kinds[index - 1])) complain(id, "the same stop twice");
    for (const stop of stops) {
      checkId(stop.id === unit.group ? `${stop.id}.hard` : stop.id);
      if (!STEPS.has(stop.kind) && stop.id !== unit.group)
        complain(stop.id, `there is no stop "${stop.kind}"`);
      const most = stop.kind === "hard" ? 4 : 3;
      if (!Number.isInteger(stop.minutes) || stop.minutes < 1 || stop.minutes > most)
        complain(stop.id, `${stop.minutes} minutes`);
    }
    if (place !== undefined) {
      const first = units.findIndex((one) => one.kind === "words");
      if (place >= first && !kinds.includes("sprint")) complain(id, "no sprint");
      if (place >= 2 && !kinds.includes("review")) complain(id, "no review");
    }
    if (kinds.includes("keys") && keys.length === 0) complain(id, "no keys to teach");
    if (kinds.includes("combos") && kind === "drill" && !drill)
      complain(id, "no movement to train");
    for (const text of [...keys, ...(drill ?? [])]) {
      if (!madeOf(text, known)) complain(id, `${text} has not been taught yet`);
      const lacking = layouts.filter((layout) => !canType(layout, text));
      // In a branch a keyboard may lack a sign, but not all of them.
      if (lacking.length > (place === undefined ? layouts.length - 1 : 0))
        complain(id, `${lacking.map((one) => one.id).join(", ")} cannot type ${text}`);
    }

    const records = fileIn(source);
    if (records) return checkRecords(unit, known, records);

    const [type = "", ...rest] = source.split(":");
    const detail = rest.join(":");
    const can = (word: string) => madeOf(word, known);
    let { words } = stock;
    let sentences = [...stock.sentences.values()].flat().map((text) => eased(text, known));
    if (type === "words") {
      const found = wordsFrom(detail, stock, usual);
      if (!found) return complain(id, `unknown source: ${source}`);
      words = found;
      // Another finger strikes some of the keys, and the words are others.
      if (detail === "same-finger")
        for (const out of WITHOUT) {
          const own = wordsFrom(detail, stock, { ...usual, out }) ?? [];
          if (own.filter(can).length < ENOUGH.words)
            complain(id, `not enough words without the fingers ${out.join(", ")}`);
        }
    } else if (type === "sentences") {
      const from = detail === "all" ? [...stock.sentences.keys()] : detail.split(",");
      const texts = from.map((one) => stock.sentences.get(one));
      if (texts.includes(undefined)) return complain(id, `unknown source: ${source}`);
      sentences = texts.flatMap((some) => some ?? []).map((text) => eased(text, known));
    } else if (type === "marks") {
      for (const mark of detail) {
        if (!known.has(mark)) complain(id, `"${mark}" has not been taught yet`);
        // Accents share a unit: one of them can be rare.
        if (letters.includes(mark)) continue;
        const those = sentences.filter((text) => text.includes(mark));
        if (those.filter(can).length < ENOUGH.sentences)
          complain(id, `not enough sentences with ${mark}${untaught(those, known)}`);
      }
      sentences = sentences.filter((text) => Array.from(detail).some((one) => text.includes(one)));
    } else if (type === "digits") {
      const digits = /^\d+$/u.test(detail) ? detail : "0123456789";
      if (!["dates", "prices", "all", digits].includes(detail) || !can(digits))
        complain(id, `not possible here: ${source}`);
    } else if (source !== "own") {
      return complain(id, `unknown source: ${source}`);
    }
    const all = { words, sentences };
    for (const what of ["words", "sentences"] as const) {
      if (!kinds.includes(what)) continue;
      const count = new Set(all[what].filter(can)).size;
      if (count < ENOUGH[what]) complain(id, `only ${count} ${what}${untaught(all[what], known)}`);
      if (place === undefined) continue;
      const before = fewest.get(unit.group) ?? { words: Infinity, sentences: Infinity };
      fewest.set(unit.group, { ...before, [what]: Math.min(before[what], count) });
    }
  };

  const checkRecords = (
    { id, kind }: Unit,
    known: ReadonlySet<string>,
    { path: from, ...range }: NonNullable<ReturnType<typeof fileIn>>,
  ): void => {
    if (!existsSync(join(ROOT, from))) return complain(id, `there is no ${from}`);
    const all = recordsOf(from);
    const mine = all.slice(range.from - 1, range.to);
    if (range.to > all.length || mine.length === 0)
      complain(id, `${from} has ${all.length} records`);
    for (const layout of layouts) {
      const missing = mine.filter((record) => !canType(layout, record)).length;
      if (missing > MOST_MISSING) complain(id, `${layout.id} cannot type ${missing} records`);
    }
    // The symbols of a programming language borrow snippets of the unit that follows.
    if (kind !== "texts") return;
    const strange = mine.filter((record) => !madeOf(record, known));
    if (strange.length > 0) complain(id, `${strange.length} records${untaught(strange, known)}`);
    const before = given.get(from) ?? [];
    for (let record = range.from; record <= range.to; record++) before.push(record);
    given.set(from, before);
  };

  if (file.language !== path.split("/")[1]) complain(language, "not the language of this folder");
  if (!sections.some(({ id }) => id === firstLate(course)))
    complain(language, `no section "${firstLate(course)}", the first after the rows of the keys`);
  for (const [key, code] of Object.entries(course.places ?? {})) {
    if (!units.some(({ keys }) => keys.includes(key))) complain(code, `nobody teaches "${key}"`);
    for (const { id, keys } of layouts)
      if (keys[code]?.[0] !== key) complain(code, `${id} has no "${key}" there`);
  }
  for (const section of sections) {
    checkId(section.id);
    checkNames(section.id, section.names);
    if (section.units.at(-1)?.stops.at(-1)?.kind !== "hard") complain(section.id, "no hard stop");
  }
  units.forEach(checkUnit);
  for (const branch of branches) {
    checkId(branch.id);
    checkNames(branch.id, branch.names);
    if (branch.reason) checkNames(`${branch.id}, reason`, branch.reason);
    if (branch.family) checkNames(`${branch.id}, family`, branch.family.names);
    if (branch.book ? branch.units.length > 0 : branch.units.length === 0)
      complain(branch.id, "a branch has either units or a book");
    if (branch.book && !existsSync(join(ROOT, `books/${branch.book}.txt`)))
      complain(branch.id, `there is no book ${branch.book}`);
    for (const unit of branch.units) checkUnit(unit, undefined);
  }

  const listOf = (folder: string) =>
    existsSync(join(ROOT, folder))
      ? readdirSync(join(ROOT, folder))
          .filter((name) => /\.(?:txt|tsv)$/u.test(name))
          .map((name) => `${folder}/${name}`)
      : [];
  // The code is there for every language, and a course can do without it.
  const files = [
    ...listOf(`languages/${language}/branches`),
    ...listOf("code").filter((one) => given.has(one)),
  ];
  for (const one of files) {
    const all = recordsOf(one).map((_, index) => index + 1);
    const used = (given.get(one) ?? []).toSorted((a, b) => a - b);
    if (used.join() !== all.join()) complain(one, "its records are not split among the units");
  }
  for (const book of listOf(`books/${language}`))
    if (!branches.some((one) => `books/${one.book}.txt` === book))
      complain(book, "no branch opens this book");

  return { problems, report: tableOf(course, fewest) };
}

const row = (...cells: readonly (string | number)[]) =>
  cells
    .map((cell, index) => (index === 0 ? String(cell).padEnd(22) : String(cell).padStart(10)))
    .join("")
    .trimEnd();

/** Units, stops and minutes of each section, and the poorest unit of each. */
function tableOf(
  { sections, branches }: Course,
  fewest: ReadonlyMap<string, { words: number; sentences: number }>,
): string {
  const line = ({ id, units }: Pick<Section, "id" | "units">) => {
    const stops = units.flatMap((unit) => unit.stops);
    const poorest = Object.values(fewest.get(id) ?? {}).map((few) => (few < Infinity ? few : ""));
    const minutes = stops.reduce((sum, stop) => sum + stop.minutes, 0);
    return row(id, units.length, stops.length, minutes, ...poorest);
  };
  const all = { id: "all of the path", units: sections.flatMap(({ units }) => units) };
  return [
    row("", "units", "stops", "minutes", "words", "sentences"),
    ...[...sections, all].map(line),
    ...branches.filter(({ book }) => !book).map(line),
    `${branches.filter(({ book }) => book).length} books`,
  ].join("\n");
}
