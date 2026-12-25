/** Whole books, typed page after page. A book remembers where the person stopped. */
import type { Run } from "../model";
import type { Text } from "./types";

export interface Book {
  /** Such as `it/pinocchio`. */
  readonly id: string;
  readonly title: string;
  readonly author: string;
  readonly chapters: readonly { readonly title: string; readonly paragraphs: readonly string[] }[];
}

/** A point of a book: the paragraph, counted from the beginning of the book, and the character. */
export interface Bookmark {
  readonly paragraph: number;
  readonly character: number;
}

/** Where the last page of this book ended. */
export function bookmarkOf(book: string, runs: readonly Run[]): Bookmark {
  throw new Error(`not written yet: ${book} ${runs.length}`);
}

/** How much of the book is behind, from 0 to 1, and the chapter that is open. */
export function progressOf(
  book: Book,
  mark: Bookmark,
): { readonly share: number; readonly chapter: number } {
  throw new Error(`not written yet: ${book.id} ${mark.paragraph}`);
}

/** The next page: whole sentences, as many as somebody types in those minutes. */
export function pageOf(
  book: Book,
  mark: Bookmark,
  letters: number,
): Text & { readonly next: Bookmark } {
  throw new Error(`not written yet: ${book.id} ${mark.paragraph} ${letters}`);
}

/** Reads the text of a book out of `content/books`, or one that somebody added. */
export function readBook(id: string, author: string, text: string): Book {
  throw new Error(`not written yet: ${id} ${author} ${text.length}`);
}
