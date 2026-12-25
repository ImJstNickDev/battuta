/** Whole books, typed page after page. A book remembers where the person stopped. */
import type { Run } from "../model";
import { loadBookList } from "./content";
import { LONGEST_TEXT, SHORTEST_TEXT, wrap } from "./lines";
import { chaptersOf, lettersOf } from "./records";
import { sentencesIn } from "./sentences";
import { adapted, plain, typable } from "./typable";
import type { Layout, Names, Text } from "./types";

export interface Chapter {
  readonly title: string;
  /** Empty while the text of this chapter has not been loaded. */
  readonly paragraphs: readonly string[];
  /** How many paragraphs it has, loaded or not. */
  readonly count: number;
  /** Its length, with a space after each paragraph. */
  readonly letters: number;
}

export interface Book {
  /** Such as `it/pinocchio`, or the place of a text of one's own, `text:<id>`. */
  readonly id: string;
  readonly title: string;
  readonly author: string;
  /** When it was written, for a book with words that nobody would use today. */
  readonly note?: Names;
  readonly chapters: readonly Chapter[];
}

/** A point of a book: the paragraph, counted from the beginning of the book, and the character. */
export interface Bookmark {
  readonly paragraph: number;
  readonly character: number;
}

const START: Bookmark = { paragraph: 0, character: 0 };

/** Minutes of a page, at the usual speed of who types it. */
export const PAGE = 3;

const placeOf = (book: string) =>
  book.startsWith("text:") ? book : `book:${book.replace("/", ".")}`;

/**
 * Where the last page of this book ended. The character can lie beyond the end of its paragraph,
 * because a page goes over several: everything here that takes a bookmark finds its place.
 */
export function bookmarkOf(book: string, runs: readonly Run[]): Bookmark {
  const place = `${placeOf(book)}.`;
  let last: Run | undefined;
  for (const run of runs)
    if (run.place.startsWith(place) && (!last || run.at >= last.at)) last = run;
  if (!last) return START;
  const [paragraph = 0, character = 0] = last.place.slice(place.length).split(".").map(Number);
  return { paragraph, character: character + lettersOf(last.lines) };
}

/** A chapter of a book, and a point inside it. */
interface Spot {
  readonly chapter: number;
  /** The first paragraph of the chapter, counted in the book. */
  readonly first: number;
  /** Counted in the chapter. */
  readonly paragraph: number;
  readonly character: number;
}

/** Nothing once the book is over. */
function spotOf(book: Book, { paragraph, character }: Bookmark): Spot | undefined {
  let first = 0;
  // Letters still to be passed, once the paragraph of the bookmark has been found.
  let left = character;
  for (const [chapter, { count, letters, paragraphs }] of book.chapters.entries()) {
    let inside = Math.max(paragraph - first, 0);
    if (inside === 0 && left >= letters) left -= letters;
    else if (inside < count) {
      if (paragraphs.length === 0) return { chapter, first, paragraph: inside, character: left };
      for (; inside < count; inside++) {
        const length = paragraphs[inside]?.length ?? 0;
        if (left < length) return { chapter, first, paragraph: inside, character: left };
        // The space after the paragraph has been typed with it.
        left = Math.max(left - length - 1, 0);
      }
    }
    first += count;
  }
  return undefined;
}

const lettersIn = (chapters: readonly Chapter[]) =>
  chapters.reduce((sum, { letters }) => sum + letters, 0);

export interface Progress {
  /** How much of the book is behind, from 0 to 1. */
  readonly share: number;
  /** The one that is open. */
  readonly chapter: number;
  /** Letters of the open chapter still to be typed. */
  readonly left: number;
  /** The last words before this point, in the same chapter. */
  readonly before: string;
}

/** Letters of the last words: enough to remember the scene. */
const REMINDER = 48;

export function progressOf(book: Book, mark: Bookmark): Progress {
  const spot = spotOf(book, mark);
  if (!spot)
    return { share: 1, chapter: Math.max(0, book.chapters.length - 1), left: 0, before: "" };
  const { paragraphs = [], letters = 0 } = book.chapters[spot.chapter] ?? {};
  const inside = lettersOf(paragraphs.slice(0, spot.paragraph)) + spot.character;
  const near = [
    paragraphs[spot.paragraph - 1] ?? "",
    (paragraphs[spot.paragraph] ?? "").slice(0, spot.character),
  ];
  const before = near.join(" ").trim();
  return {
    share: (lettersIn(book.chapters.slice(0, spot.chapter)) + inside) / lettersIn(book.chapters),
    chapter: spot.chapter,
    left: letters - inside,
    before: before.length > REMINDER ? before.slice(-REMINDER).replace(/^\S* /u, "") : before,
  };
}

/** What would be left of a chapter after a page is too little for another one. */
const crumb = (page: number) => Math.max(page / 3, SHORTEST_TEXT);

/** Pages until the end of the open chapter, at so many letters each. */
export const pagesIn = (left: number, letters: number): number => {
  const page = Math.max(letters, SHORTEST_TEXT);
  return Math.max(1, Math.ceil((left - crumb(page)) / page));
};

export interface Page extends Text {
  /** Where this page starts: what its run has to write in its place. */
  readonly from: Bookmark;
  /** Where the page after this one starts. */
  readonly next: Bookmark;
  /** Characters of the book that this keyboard does not have, typed as `?`. */
  readonly odd: string;
}

/**
 * The next page: whole sentences, as many as somebody types in those minutes, and never beyond the
 * end of a chapter. No lines are left once the book is over.
 */
export function pageOf(book: Book, mark: Bookmark, letters: number, layout?: Layout): Page {
  const spot = spotOf(book, mark);
  if (!spot) return { lines: [], glue: " ", fresh: "", from: mark, next: mark, odd: "" };
  const { paragraphs = [], count = 0 } = book.chapters[spot.chapter] ?? {};
  if (paragraphs.length === 0) throw new Error(`Chapter ${spot.chapter} has not been loaded`);
  const wanted = Math.max(letters, SHORTEST_TEXT);

  // The words of each paragraph.
  const parts: string[][] = [];
  let size = 0;
  let { paragraph, character } = spot;
  const from = { paragraph: spot.first + paragraph, character };
  const all = lettersOf(paragraphs.slice(paragraph)) - character;
  const goal = all - wanted < crumb(wanted) ? all : wanted;
  while (paragraph < count) {
    const text = paragraphs[paragraph] ?? "";
    const words: string[] = [];
    for (const sentence of sentencesFrom(text, character)) {
      // One more sentence only if it brings the page nearer to its length. What somebody is about to
      // say stays with the words that announce it.
      const announced = parts.at(-1)?.at(-1)?.endsWith(":") ?? false;
      if (size >= SHORTEST_TEXT && size + sentence.length / 2 > goal && !announced) return done();
      if (words.length === 0) parts.push(words);
      words.push(...sentence.split(" "));
      size += sentence.length + 1;
      character += sentence.length + 1;
    }
    paragraph++;
    character = 0;
  }
  return done();

  function done(): Page {
    // As in print, a paragraph begins on a new line: that is how somebody sees who is speaking.
    const lines = parts.flatMap((words) => wrap(words).lines);
    const { text, odd } = layout
      ? adapted(lines.join("\n"), new Set([...typable(layout), "\n"]))
      : { text: lines.join("\n"), odd: "" };
    return {
      lines: text.split("\n"),
      glue: " ",
      fresh: "",
      from,
      next: { paragraph: (spot?.first ?? 0) + paragraph, character },
      odd,
    };
  }
}

/** As many words as a text can have, or a single word that is even longer. */
const PIECE = new RegExp(`\\S.{0,${LONGEST_TEXT - 1}}(?= |$)|\\S+`, "gu");

/**
 * Sentences from a point of a paragraph. One longer than any text is cut at its stronger marks. In
 * a text without marks, or without capitals, the cut falls between two words.
 */
const sentencesFrom = (paragraph: string, character: number) =>
  sentencesIn(paragraph.slice(character))
    .flatMap((one) => (one.length > LONGEST_TEXT ? one.split(/(?<=[;:]) /u) : [one]))
    .flatMap((one) => (one.length > LONGEST_TEXT ? (one.match(PIECE) ?? []) : [one]));

/** Reads the text of a book out of `content/books`, or one that somebody added. */
export function readBook(id: string, author: string, text: string, title = ""): Book {
  const chapters = chaptersOf(unfolded(text)).flatMap((chapter) => {
    const paragraphs = chapter.paragraphs.map(plain).filter(Boolean);
    const { length: count } = paragraphs;
    return count > 0
      ? [{ title: chapter.title, paragraphs, count, letters: lettersOf(paragraphs) }]
      : [];
  });
  return { id, title: title || (chapters[0]?.title ?? ""), author, chapters };
}

/**
 * One line for each paragraph. Many plain texts break their lines at a fixed width instead, and
 * leave an empty line after each paragraph.
 */
function unfolded(text: string): string {
  const lines = text.replaceAll(/\r\n?|\u2028|\u2029/gu, "\n").replaceAll("\t", " ");
  const folded = /\n *\n/u.test(lines) && lines.split("\n").every((line) => line.length <= 100);
  return folded
    ? lines
        .split(/\n(?: *\n)+/u)
        .map((block) => block.replaceAll(/(?<!^#.*)\n(?!# )/gmu, " "))
        .join("\n")
    : lines;
}

/** Brings the whole book: whoever has begun it can go on without a network. */
export async function bringBook(id: string): Promise<void> {
  const { chapters } = await loadBookList(id);
  // One after the other: somebody is typing.
  for (const { load } of chapters) await load();
}

/** A book of `content/books`, with the text of the chapter that a bookmark needs. */
export async function loadBook(id: string, mark: Bookmark = START): Promise<Book> {
  const { title, author, note, chapters: list } = await loadBookList(id);
  const texts = new Map<number, readonly string[]>();
  for (;;) {
    const chapters = list.map(({ title: name, count, letters }, at) => {
      return { title: name, count, letters, paragraphs: texts.get(at) ?? [] };
    });
    const book = { id, title, author, chapters, ...(note && { note }) };
    const chapter = spotOf(book, mark)?.chapter;
    if (chapter === undefined || texts.has(chapter)) return book;
    // A bookmark at the end of a chapter shows it only once its text is here: then the next one.
    const text = await list[chapter]?.load();
    texts.set(chapter, text?.default.split("\n") ?? []);
  }
}
