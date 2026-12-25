/** What the pages say of a book: its chapters, where somebody is, how much is left. */
import { curved } from "../../app/names";
import { inPercent } from "../../app/numbers";
import { type Book, type Bookmark, pagesIn, type Progress, progressOf } from "../../learn/books";
import { m } from "../../paraglide/messages";
import type { Item, Row } from "./items";

/** Chapters behind and ahead of the open one: a novel has more than a window can hold. */
const [BEFORE, AFTER] = [3, 6];

/** `Capitolo III - L'incrociatore` has a name and a title. */
const titleOf = (book: Book, chapter: number): readonly [name: string, title: string] => {
  const [name = "", ...rest] = curved(book.chapters[chapter]?.title ?? "").split(" - ");
  return [name || m.path_chapter({ number: chapter + 1 }), rest.join(" - ")];
};

/** The names of the chapters of some books tell the whole story: two lines are enough. */
const LONG = 36;

export function chapterName(book: Book, chapter: number): string {
  const [name] = titleOf(book, chapter);
  return name.length > LONG ? `${name.slice(0, LONG).replace(/[\s\p{P}]+\S*$/u, "")}…` : name;
}

/** `ancora 7 pagine`, until the end of the open chapter. */
export const pagesOf = ({ left }: Progress, letters: number): string =>
  m.path_pages({ pages: pagesIn(left, letters) });

/** `Capitolo III, ancora 7 pagine`. A text without chapters has only its pages. */
export const pagesFrom = (book: Book, now: Progress, letters: number): string => {
  const pages = pagesOf(now, letters);
  return book.chapters.length > 1
    ? m.path_chapter_pages({ chapter: chapterName(book, now.chapter), pages })
    : pages.charAt(0).toUpperCase() + pages.slice(1);
};

/** The words after which somebody goes on, or nothing at the beginning of a chapter. */
export const reminderOf = ({ before }: Progress): string =>
  before && m.path_book_after({ words: before });

/** The chapters of a book, around the one that is open. */
export function chaptersOf(book: Book, now: Progress, letters: number, place: string): Row {
  const { chapter } = now;
  const first = Math.max(0, chapter - BEFORE);
  const chapters = book.chapters.slice(first, chapter + AFTER);
  const left = book.chapters.length - first - chapters.length;
  const itemOf = (_: unknown, index: number): Item => {
    const at = first + index;
    const [name, title] = titleOf(book, at);
    const open = at === chapter;
    return {
      name,
      task: (open && reminderOf(now)) || title,
      time: open ? pagesOf(now, letters) : "",
      hint: "",
      state: open ? "now" : at > chapter ? "later" : "done",
      extra: false,
      ...(open && { place, begun: now.share > 0 }),
    };
  };
  return {
    items: chapters.map(itemOf),
    here: chapter - first,
    prize:
      left > 0
        ? { name: m.path_chapters_left({ left }), hint: "" }
        : { name: m.path_book_end(), hint: "" },
  };
}

/** Where somebody is in it, once they have begun. */
export function shareOf({ share }: Progress): string {
  if (share >= 1) return m.path_book_finished();
  return share === 0 ? "" : m.path_book_at({ share: inPercent(share) });
}

/** Who wrote it, and where somebody is in it. */
export function leadOf(book: Book, mark: Bookmark): string {
  const author = book.author.replace(/ \(.*/u, "");
  return [author && m.path_book_by({ author }), shareOf(progressOf(book, mark))]
    .filter(Boolean)
    .join(" ");
}
