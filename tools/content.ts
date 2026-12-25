/**
 * Checks everything in `content/`: formats, characters, lengths, doubles, sources.
 *
 *   node tools/content.ts check              all of it
 *   node tools/content.ts check it/sentences only the paths that contain this
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, extname, join } from "node:path";
import { checkCourse } from "./course.ts";

interface Language {
  readonly code: string;
  readonly letters: string;
  readonly marks: string;
  readonly stages: readonly (readonly [name: string, letters: string])[];
}

const ROOT = "content";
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

function languageIn(code: string): Language {
  const language: Language = JSON.parse(read(`languages/${code}/language.json`));
  return language;
}

const languages = new Map(
  readdirSync(join(ROOT, "languages")).map((code) => [code, languageIn(code)]),
);

function languageOf(path: string): Language | undefined {
  const [folder, code = ""] = path.split("/");
  return folder === "languages" || folder === "books" ? languages.get(code) : undefined;
}

/** The characters of a text that the language does not have. */
function strangers(text: string, { letters, marks }: Language, more = ""): string {
  const known = new Set(`${letters}${letters.toUpperCase()}${marks}${more}0123456789 `);
  // The Italian keyboard of Windows has no capitals with an accent.
  for (const letter of letters) if (letter > "\u007F") known.delete(letter.toUpperCase());
  return [...new Set(Array.from(text).filter((character) => !known.has(character)))].join("");
}

/** The first group of rows that can write a text. */
function stageOf(text: string, { stages }: Language): string {
  const known = new Set(" ");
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

function checkWords(path: string, language: Language): void {
  const rows = linesOf(path).map((line) => line.split("\t"));
  const early = basename(path) === "early.tsv";
  let last = Number.POSITIVE_INFINITY;
  rows.forEach(([word = "", count, ...rest], index) => {
    const odd = strangers(word, { ...language, marks: "'" });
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
    `${path}: ${words.length} words${early ? ` (${countStages(path, words, language)})` : ""}`,
  );
}

/** Where each sentence of the other files was met. */
const met = new Map<string, string>();

function checkSentences(path: string, language: Language): void {
  const rows = linesOf(path).map((line) => line.split("\t"));
  // "facts-sky" and "facts-body" are both facts.
  const [kind = ""] = basename(path, ".tsv").split("-");
  rows.forEach(([text = "", source, ...rest], index) => {
    const length = Array.from(text).length;
    if (length < (kind === "early" ? 10 : SENTENCE.shortest) || length > SENTENCE.longest)
      complain(path, index + 1, `${length} characters: ${text}`);
    const odd = strangers(text, language, "%");
    if (odd) complain(path, index + 1, `"${odd}" cannot be used: ${text}`);
    if (/ {2}| [.,;:!?)]/u.test(text)) complain(path, index + 1, `spaces: ${text}`);
    if (kind !== "early" && !/^["\d\p{Lu}].*[.!?]"?$/u.test(text))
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
  const rows = linesOf(path).map((line) => line.split("\t"));
  rows.forEach((columns, index) => {
    if (columns.length !== 3 || columns.some((column) => !column))
      complain(path, index + 1, "columns");
  });
  checkDoubles(
    path,
    rows.map(([command = ""]) => Array.from(command, (one) => one.codePointAt(0)).join("x")),
  );
  report.push(`${path}: ${rows.length} commands`);
}

function checkLicence(path: string): void {
  let folder = dirname(path);
  let found = existsSync(join(ROOT, `${path}.licence.json`)) ? `${path}.licence.json` : "";
  while (!found) {
    const candidate = join(folder, "licence.json");
    if (existsSync(join(ROOT, candidate))) found = candidate;
    else if (folder === ".") return complain(path, 1, "no licence");
    else folder = dirname(folder);
  }
  const licence: Record<string, unknown> = JSON.parse(read(found));
  for (const field of ["title", "author", "url", "licence", "changes"])
    if (typeof licence[field] !== "string") complain(found, 1, `no "${field}"`);
}

function check(path: string): void {
  const language = languageOf(path);
  const name = basename(path);
  checkLicence(path);
  if (name === "course.json") {
    const { problems: more, report: table } = checkCourse(path);
    problems.push(...more);
    return void report.push(`${path}:\n${table}`);
  }
  if (extname(path) === ".json") return void JSON.parse(read(path));
  if (name === "terminal.tsv") return checkTerminal(path);
  if (extname(path) === ".txt") return checkRecords(path, language);
  if (!language) return complain(path, 1, "nothing reads this file");
  if (path.includes("/sentences/")) return checkSentences(path, language);
  if (name === "numbers.tsv") return checkNumbers(path, language);
  checkWords(path, language);
}

const [command, only = ""] = process.argv.slice(2);
if (command !== "check") {
  console.error("Usage: node tools/content.ts check [part of a path]");
  process.exit(2);
}
readdirSync(ROOT, { recursive: true, encoding: "utf8" })
  .filter((path) => [".tsv", ".txt", ".json"].includes(extname(path)))
  .filter((path) => !path.endsWith("licence.json") && path.includes(only))
  .toSorted()
  .forEach(check);
console.log(report.join("\n"));
if (problems.length > 0) {
  console.error(`\n${problems.slice(0, 60).join("\n")}`);
  if (problems.length > 60) console.error(`and ${problems.length - 60} more`);
  process.exitCode = 1;
}
