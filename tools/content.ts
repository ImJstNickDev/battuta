/**
 * Checks everything in `content/`: formats, characters, lengths, doubles, sources.
 *
 *   node tools/content.ts check              all of it
 *   node tools/content.ts check it           only this language, or this folder
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, extname, join } from "node:path";
import { canType } from "../web/src/learn/layouts.ts";
import type { Layout } from "../web/src/learn/types.ts";
import { checkCourse } from "./course.ts";

interface Language {
  readonly code: string;
  readonly letters: string;
  readonly marks: string;
  readonly keyboards: readonly string[];
  readonly spaced?: string;
  readonly never?: readonly string[];
  readonly stages: readonly (readonly [name: string, letters: string])[];
}

const ROOT = process.env.BATTUTA_CONTENT ?? "content";
const SENTENCE = { shortest: 20, longest: 80 };
/** Characters that word processors put in place of the ones on the keys. */
const LOOKALIKES = /[‘’“”«»…–—\u00A0\u200B]/u;

const problems: string[] = [];
const report: string[] = [];

const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

function complain(path: string, line: number, what: string): void {
  problems.push(`${ROOT}/${path}:${line}: ${what}`);
}

/** The lines of a file, after the checks that hold for all of them. */
function linesOf(path: string): string[] {
  const text = read(path);
  if (text !== text.normalize("NFC")) complain(path, 1, "not in NFC");
  if (text.includes("\r")) complain(path, 1, "has carriage returns");
  if (!text.endsWith("\n")) complain(path, 1, "the last line has no line feed");
  const lines = text.split("\n").slice(0, -1);
  lines.forEach((line, index) => {
    if (line !== line.trimEnd()) complain(path, index + 1, "spaces at the end");
    if (LOOKALIKES.test(line)) complain(path, index + 1, `not on the keyboard: ${line}`);
  });
  return lines;
}

function languageOf(path: string): Language | undefined {
  const [folder, code] = path.split("/");
  if (folder !== "languages" && folder !== "books") return undefined;
  const language: Language = JSON.parse(read(`languages/${code}/language.json`));
  return language;
}

const layouts = new Map<string, Layout>();
function layoutOf(id: string): Layout {
  const layout: Layout = layouts.get(id) ?? JSON.parse(read(`layouts/${id}.json`));
  layouts.set(id, layout);
  return layout;
}

/** The characters of a text that the language does not have. */
function strangers(text: string, { letters, marks, keyboards }: Language, more = ""): string {
  // The Italian keyboard of Windows has no capitals with an accent.
  const capitals = Array.from(letters.toUpperCase()).filter((capital) =>
    keyboards.every((id) => canType(layoutOf(id), capital)),
  );
  const known = new Set(`${letters}${capitals.join("")}${marks}${more}0123456789 `);
  return [...new Set(Array.from(text).filter((character) => !known.has(character)))].join("");
}

/** The first group of rows that can write a text. */
function stageOf(text: string, { stages }: Language): string {
  // An early sentence has the commas that it cannot do without, and waits for that key.
  const known = new Set(" ,");
  for (const [name, letters] of stages) {
    for (const letter of letters) known.add(letter);
    if (Array.from(text).every((character) => known.has(character))) return name;
  }
  return "later";
}

function countStages(path: string, texts: readonly string[], language: Language): string {
  const counts = new Map<string, number>();
  for (const text of texts) {
    const stage = stageOf(text, language);
    if (stage === "later") complain(path, texts.indexOf(text) + 1, `not only row letters: ${text}`);
    counts.set(stage, (counts.get(stage) ?? 0) + 1);
  }
  return Array.from(counts, ([stage, count]) => `${stage} ${count}`).join(", ");
}

const plainOf = (text: string) => text.toLowerCase().replaceAll(/[^\p{L}\p{N}]+/gu, " ");

function checkDoubles(path: string, texts: readonly string[]): void {
  const seen = new Map<string, number>();
  texts.forEach((text, index) => {
    const key = plainOf(text);
    const before = seen.get(key);
    if (before !== undefined) complain(path, index + 1, `same as line ${before + 1}: ${text}`);
    else seen.set(key, index);
  });
}

/** Vulgar words, which only the books of a hundred years ago can have. */
function checkManners(path: string, never: readonly string[]): void {
  read(path)
    .split("\n")
    .forEach((line, index) => {
      const words = line.toLowerCase().match(/\p{L}+/gu) ?? [];
      const vulgar = words.find((word) => never.includes(word));
      if (vulgar) complain(path, index + 1, `vulgar: ${vulgar}`);
    });
}

function checkWords(path: string, language: Language): void {
  const rows = linesOf(path).map((line) => line.split("\t"));
  const early = basename(path) === "early.tsv";
  let last = Number.POSITIVE_INFINITY;
  rows.forEach(([word = "", count, ...rest], index) => {
    const odd = strangers(word, { ...language, marks: early ? "'-/" : "'" });
    if (!word || word.includes(" ") || odd) complain(path, index + 1, `not a word: ${word}`);
    if (rest.length > 0 || (count === undefined) !== early) complain(path, index + 1, "columns");
    if (early) return;
    const often = Number(count);
    if (!(often > 0) || often > last) complain(path, index + 1, `frequency out of order: ${count}`);
    last = often;
  });
  const words = rows.map(([word = ""]) => word);
  checkDoubles(path, words);
  report.push(
    `${path}: ${words.length} words${
      early
        ? ` (${countStages(
            path,
            words.map((word) => word.replaceAll(/['/-]/gu, "")),
            language,
          )})`
        : ""
    }`,
  );
}

/** One word in each line, short enough for a text of words. */
function checkList(path: string, language: Language): void {
  const words = linesOf(path);
  words.forEach((word, index) => {
    const odd = strangers(word, { ...language, marks: "'" });
    if (!/^[\p{L}']{2,15}$/u.test(word) || odd) complain(path, index + 1, `not a word: ${word}`);
    if (basename(path) === "names.tsv" && !/^\p{Lu}/u.test(word))
      complain(path, index + 1, `a name has a capital: ${word}`);
  });
  checkDoubles(path, words);
  report.push(`${path}: ${words.length} words`);
}

/** Where each sentence of the other files was met. */
const met = new Map<string, string>();

function checkSentences(path: string, language: Language): void {
  const rows = linesOf(path).map((line) => line.split("\t"));
  // "facts-sky" and "facts-body" are both facts.
  const [kind = ""] = basename(path, ".tsv").split("-");
  const strays = (text: string, mark: string) =>
    language.spaced?.includes(mark)
      ? new RegExp(`(?<=[\\p{L}\\d])\\${mark}`, "u").test(text)
      : text.includes(` ${mark}`);
  rows.forEach(([text = "", source, ...rest], index) => {
    const length = Array.from(text).length;
    if (length < (kind === "early" ? 10 : SENTENCE.shortest) || length > SENTENCE.longest)
      complain(path, index + 1, `${length} characters: ${text}`);
    const odd = strangers(text, language, "%");
    if (odd) complain(path, index + 1, `"${odd}" cannot be used: ${text}`);
    if (/ {2}/u.test(text) || Array.from(".,;:!?)").some((mark) => strays(text, mark)))
      complain(path, index + 1, `spaces: ${text}`);
    if (kind !== "early" && !/^(?:[¿¡"]*\p{Lu}|"?\d).*[.!?]"?$/u.test(text))
      complain(path, index + 1, `no capital or no full stop: ${text}`);
    if (rest.length > 0 || (kind === "facts") !== /^https:\/\/\S+$/u.test(source ?? ""))
      complain(path, index + 1, `the source is only for facts, and has to be an address: ${text}`);
  });
  const texts = rows.map(([text = ""]) => text);
  checkDoubles(path, texts);
  // The early ones may be easier copies of the others.
  if (kind !== "early")
    texts.forEach((text, index) => {
      const key = `${dirname(path)} ${plainOf(text)}`;
      const before = met.get(key);
      if (before && before !== path) complain(path, index + 1, `also in ${before}: ${text}`);
      met.set(key, path);
    });
  report.push(
    `${path}: ${texts.length} sentences${kind === "early" ? ` (${countStages(path, texts, language)})` : ""}`,
  );
}

function checkNumbers(path: string, language: Language): void {
  const rows = linesOf(path).map((line) => line.split("\t"));
  rows.forEach(([kind = "", phrase = "", ...rest], index) => {
    if (rest.length > 0 || !/^(?:any|dates|prices)$/u.test(kind))
      complain(path, index + 1, `any, dates or prices, then a phrase: ${kind}`);
    const places = Array.from(phrase.matchAll(/\{(\d+)-(\d+)\}/gu));
    if (places.some(([, from, to]) => Number(from) > Number(to)))
      complain(path, index + 1, `the first number is the smaller one: ${phrase}`);
    if (!/\d/u.test(phrase)) complain(path, index + 1, `no number: ${phrase}`);
    const odd = strangers(phrase.replaceAll(/\{\d+-\d+\}/gu, ""), language, "%/€$+");
    if (odd) complain(path, index + 1, `"${odd}" cannot be used: ${phrase}`);
  });
  checkDoubles(
    path,
    rows.map(([, phrase = ""]) =>
      phrase.replaceAll(/[^\p{L}\p{N}]/gu, (one) => `x${one.charCodeAt(0)}`),
    ),
  );
  report.push(`${path}: ${rows.length} phrases`);
}

function checkRecords(path: string, language: Language | undefined): void {
  const lines = linesOf(path);
  const titles: string[] = [];
  let size = 0;
  lines.forEach((line, index) => {
    if (line.startsWith("# ")) {
      if (titles.length > 0 && size === 0) complain(path, index, "a record without text");
      titles.push(line);
      size = 0;
      return;
    }
    if (titles.length === 0) complain(path, index + 1, "starts without a title");
    if (line.includes("\t")) complain(path, index + 1, "has a tab");
    size += line.length;
    if (!language) return;
    const odd = strangers(line, language, "%/@&€$+=*#");
    if (odd) complain(path, index + 1, `"${odd}" cannot be used: ${line.slice(0, 60)}`);
  });
  report.push(`${path}: ${titles.length} records, ${lines.join("").length} characters`);
}

function checkTerminal(path: string): void {
  const [names = [], ...rows] = linesOf(path).map((line) => line.split("\t"));
  if (names[0] !== "command" || !names.includes("en"))
    complain(path, 1, "not the names of columns");
  rows.forEach((columns, index) => {
    if (columns.length !== names.length || columns.some((column) => !column))
      complain(path, index + 2, "columns");
  });
  checkDoubles(
    path,
    rows.map(([command = ""]) => Array.from(command, (one) => one.codePointAt(0)).join("x")),
  );
  report.push(`${path}: ${rows.length} commands`);
}

function checkLicence(path: string): void {
  // The app takes the title and the author of a book from there.
  if (path.startsWith("books/") && !existsSync(join(ROOT, `${path}.licence.json`)))
    return complain(path, 1, "a book has a licence of its own, with its title and its author");
  let folder = dirname(path);
  let found = existsSync(join(ROOT, `${path}.licence.json`)) ? `${path}.licence.json` : "";
  while (!found) {
    const candidate = join(folder, "licence.json");
    if (existsSync(join(ROOT, candidate))) found = candidate;
    else if (folder === ".") return complain(path, 1, "no licence");
    else folder = dirname(folder);
  }
}

function checkFields(path: string): void {
  const licence: Record<string, unknown> = JSON.parse(read(path));
  for (const field of ["title", "author", "url", "licence", "changes"])
    if (typeof licence[field] !== "string") complain(path, 1, `no "${field}"`);
}

function check(path: string): void {
  if (path.endsWith("licence.json")) return checkFields(path);
  const language = languageOf(path);
  const name = basename(path);
  checkLicence(path);
  if (path.startsWith("languages/") && extname(path) !== ".json")
    checkManners(path, language?.never ?? []);
  if (name === "course.json") {
    const { problems: more, report: table } = checkCourse(path);
    problems.push(...more);
    return void report.push(`${path}:\n${table}`);
  }
  if (extname(path) === ".json") {
    // The app looks for a language by its folder, and for a keyboard by its file.
    const { code, id }: { code?: string; id?: string } = JSON.parse(read(path));
    const wanted = name === "language.json" ? basename(dirname(path)) : basename(name, ".json");
    if ((code ?? id) !== wanted) complain(path, 1, `calls itself "${code ?? id}"`);
    if (code && !existsSync(join(ROOT, dirname(path), "course.json")))
      complain(path, 1, "there is no course.json next to it");
    return;
  }
  if (name === "terminal.tsv") return checkTerminal(path);
  if (extname(path) === ".txt") return checkRecords(path, language);
  if (!language) return complain(path, 1, "nothing reads this file");
  if (path.includes("/sentences/")) return checkSentences(path, language);
  if (name === "numbers.tsv") return checkNumbers(path, language);
  if (name === "alone.tsv" || name === "names.tsv") return checkList(path, language);
  checkWords(path, language);
}

const [command, only = ""] = process.argv.slice(2);
if (command !== "check") {
  console.error("Usage: node tools/content.ts check [language or folder]");
  process.exit(2);
}
// "es" is a whole name in the path: a part of one would be in every "languages" too.
const wanted = (path: string) => `/${ROOT}/${path}`.includes(`/${only.replace(/\/$/u, "")}/`);
const paths = readdirSync(ROOT, { recursive: true, encoding: "utf8" })
  .filter((path) => [".tsv", ".txt", ".json"].includes(extname(path)))
  .filter((path) => !only || wanted(`${path}/`))
  .toSorted();
if (paths.length === 0) problems.push(`${ROOT}: nothing here is called ${only}`);
for (const path of paths) {
  try {
    check(path);
  } catch (error) {
    // A file that is missing, or JSON with a comma too many.
    problems.push(`${ROOT}/${path}: ${String(error)}`);
  }
}
console.log(report.join("\n"));
if (problems.length > 0) {
  console.error(`\n${problems.slice(0, 60).join("\n")}`);
  if (problems.length > 60) console.error(`and ${problems.length - 60} more`);
  process.exitCode = 1;
} else console.log("\nNothing is wrong.");
