/** What the pages of the path ask for only when it is needed. */
import { part } from "../../app/part";
import type { Book } from "../../learn/books";
import type { Run } from "../../model";
import { app } from "../../state/app.svelte";

export const fork = part(() => import("./Fork.svelte"));
export const reading = part(() => import("./Reading.svelte"));
export const road = part(() => import("./Road.svelte"));

let last: { readonly id: string; readonly runs: readonly Run[]; readonly book: Book } | undefined;

/** A book, with the chapter where somebody is. */
export function bookOf(id: string): Book | Promise<Book> {
  const { runs } = app;
  return last?.id === id && last.runs === runs ? last.book : open(id, runs);
}

async function open(id: string, runs: readonly Run[]): Promise<Book> {
  const { bookmarkOf, loadBook } = await import("../../learn/books");
  const book = await loadBook(id, bookmarkOf(id, runs));
  last = { id, runs, book };
  return book;
}

/** A path or a branch as it is about to be opened: until all of it is here, the page before stays. */
export const comes = (book: string | undefined): Promise<unknown> =>
  Promise.all([
    app.settings.path === "road" ? road() : undefined,
    book ? reading() : undefined,
    book ? bookOf(book) : undefined,
  ]);
