/** Texts that people bring themselves: pasted, or out of a file. Read in the browser, never sent as files. */

import type { Event } from "../model";

/** One that the person keeps. Its body is large: only who types it asks for it. */
export interface Kept {
  readonly id: string;
  readonly title: string;
  readonly author: string;
}

/** Texts that a person can keep at once, bytes of each once it is packed, letters of a name. */
export const MOST_TEXTS = 20;
export const LARGEST_TEXT = 2 << 20;
export const LONGEST_NAME = 120;

/** Where it is typed: followed by a paragraph and a character, like the page of a book. */
export const ownPlace = (id: string): string => `text:${id}`;

/**
 * A name as it can stand on a page: some characters turn the line around, or pile up over the lines
 * above, and those that nobody sees make two names look the same.
 */
const shown = (name: string): string =>
  name
    .normalize("NFC")
    .replaceAll(/\s+/gu, " ")
    .replaceAll(/[\p{Cc}\p{Cf}]/gu, "")
    .replaceAll(/(\p{M}{2})\p{M}+/gu, "$1")
    .trim();

/** The texts that a person has now, the latest first. */
export function textsIn(events: readonly Event[]): readonly Kept[] {
  const names = new Map<string, Kept>();
  const here: string[] = [];
  const dropped = new Set<string>();
  for (const { id, kind, data } of events) {
    if (kind === "drop") dropped.add(data.id);
    if (kind !== "text") continue;
    names.set(data.id, {
      id: data.id,
      title: shown(data.title) || "…",
      author: shown(data.author),
    });
    // A name alone, whose text went away with a reset, is not a text.
    if (data.id === id) here.unshift(id);
  }
  return here.flatMap((id) => (dropped.has(id) ? [] : (names.get(id) ?? [])));
}

/** Something to type page after page: `text` has a line `# title` before each chapter. */
export interface OwnText {
  readonly title: string;
  readonly author: string;
  readonly text: string;
}

/**
 * Why a file cannot be typed: too `large`, `protected` against copying, `broken`, `unknown` to us,
 * or `empty` of text. `full`: the person keeps as many texts as they can.
 */
export type Trouble = "large" | "protected" | "broken" | "unknown" | "empty" | "full";

export class TextError extends Error {
  readonly trouble: Trouble;

  constructor(trouble: Trouble) {
    super(trouble);
    this.trouble = trouble;
  }
}

/** Bytes of a file. */
export const LARGEST_FILE = 20 << 20;

/** Titles alone are nothing to type. */
export const isEmpty = (text: string): boolean => !/^(?!# ).*\S/mu.test(text);

/** A text without a name takes its first line, or as much of it as makes a name. */
export function firstOf(text: string): string {
  const line = /\S.*/u.exec(text.replace(/^\s*# /u, ""))?.[0].trim() ?? "";
  return line.length <= 60
    ? line
    : `${line.slice(0, 61).replace(/[\s\p{P}]*\S*$/u, "") || line.slice(0, 59)}…`;
}

const isZip = (bytes: Uint8Array) => bytes[0] === 0x50 && bytes[1] === 0x4b;

export async function readFile(file: File): Promise<OwnText> {
  if (file.size > LARGEST_FILE) throw new TextError("large");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const name = file.name
    .replace(/\.[^.]+$/u, "")
    .replaceAll("_", " ")
    .trim();
  const own = isZip(bytes)
    ? await (await import("./epub")).readEpub(bytes)
    : readPlain(decode(bytes));
  if (isEmpty(own.text)) throw new TextError("empty");
  return { ...own, title: own.title || name };
}

/** Most files are UTF-8. The others come from old Windows computers. */
function decode(bytes: Uint8Array): string {
  const [first, second] = bytes;
  let text: string;
  if (first === 0xff && second === 0xfe) text = new TextDecoder("utf-16le").decode(bytes);
  else if (first === 0xfe && second === 0xff) text = new TextDecoder("utf-16be").decode(bytes);
  else
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      text = new TextDecoder("windows-1252").decode(bytes);
    }
  // A picture, a PDF, a document of a word processor.
  if (text.includes("\0") || text.startsWith("%PDF")) throw new TextError("unknown");
  return text;
}

/** `Capitolo 3`, `CHAPTER IV. The Rabbit`: a line with a word and its number. */
const HEADING = /^ *(\p{L}+) +(?:\d{1,3}|[IVXLC]+)(?: *[-–—.:].{0,60})?$/gmu;

/** A book in a plain file has chapters too. A word with one number alone is not enough. */
function titled(text: string): string {
  const words = Array.from(text.matchAll(HEADING), ([, word]) => word?.toLowerCase());
  const chapter = words.find((word, at) => words.indexOf(word) < at);
  return chapter === undefined
    ? text
    : text.replaceAll(HEADING, (line, word: string) =>
        word.toLowerCase() === chapter ? `# ${line.trim()}` : line,
      );
}

/** Books of Project Gutenberg carry their title, and a licence around the text. */
export function readPlain(raw: string): OwnText {
  const text = raw.replaceAll(/\r\n?/gu, "\n");
  const field = (name: string) =>
    new RegExp(`^${name}: *(.+)$`, "mu").exec(text.slice(0, 5000))?.[1]?.trim() ?? "";
  const book = /^\*\*\* ?START OF [^\n]*\n(.*?)^\*\*\* ?END OF /msu.exec(text)?.[1];
  return book === undefined
    ? { title: "", author: "", text: titled(text) }
    : { title: field("Title"), author: field("Author"), text: titled(book.trim()) };
}
