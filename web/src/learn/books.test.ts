import { parts } from "virtual:content";
import { beforeAll, describe, expect, it } from "vitest";
import type { Run } from "../model";
import {
  type Bookmark,
  bookmarkOf,
  loadBook,
  pageOf,
  pagesIn,
  progressOf,
  readBook,
} from "./books";
import { loadLayout } from "./content";
import type { Layout } from "./types";

const BOOKS = Object.keys(parts)
  .filter((name) => name.startsWith("books/"))
  .map((name) => name.slice("books/".length));
const START: Bookmark = { paragraph: 0, character: 0 };

let layout: Layout;
beforeAll(async () => {
  layout = await loadLayout("us");
});

/** A run with nothing but what a bookmark needs. */
const runOf = (book: string, mark: Bookmark, lines: readonly string[], at: number): Run => ({
  id: "",
  at,
  day: "2026-12-25",
  place: `book:${book.replace("/", ".")}.${mark.paragraph}.${mark.character}`,
  language: "it",
  layout: "us",
  lines,
  glue: " ",
  manner: "stop",
  score: { version: 1, typed: 0, right: 0, kept: 0, time: 0 },
  grain: 1,
});

describe("books", () => {
  it("are all found", () => {
    expect(BOOKS).toEqual(expect.arrayContaining(["en/alice", "it/pinocchio"]));
  });

  it.each(BOOKS)(
    "%s is typed from the first word to the last, once",
    async (id) => {
      const typed: string[] = [];
      const whole: string[] = [];
      let mark = START;
      let share = -1;
      let chapter = -1;
      for (let page = 0; ; page++) {
        const book = await loadBook(id, mark);
        const progress = progressOf(book, mark);
        expect(progress.share).toBeGreaterThan(share);
        if (progress.chapter !== chapter)
          whole.push(...(book.chapters[progress.chapter]?.paragraphs ?? []));
        ({ share, chapter } = progress);
        const { lines, next, odd } = pageOf(book, mark, 60 + ((page * 137) % 1100));
        if (lines.length === 0) break;
        expect(odd).toBe("");
        typed.push(lines.join(" "));
        // Whole sentences, or the end of a paragraph.
        if (next.character > 0) expect(lines.at(-1)).toMatch(/[.!?;:]["')]*$/u);
        // The runs alone say where the page ended.
        const found = bookmarkOf(id, [runOf(id, mark, lines, page)]);
        const after = await loadBook(id, found);
        expect(progressOf(after, found)).toEqual(progressOf(after, next));
        mark = found;
      }
      expect(share).toBe(1);
      expect(typed.join(" ")).toBe(whole.join(" "));
    },
    30_000,
  );

  it("gives lines of a length that eyes can follow", async () => {
    const book = await loadBook("it/pinocchio");
    let mark = START;
    for (let page = 0; page < 5; page++) {
      const { lines, next } = pageOf(book, mark, 300);
      expect(lines.join(" ").length).toBeGreaterThan(120);
      for (const line of lines) expect(line.length).toBeLessThanOrEqual(44);
      mark = next;
    }
  });

  it("begin a new line where a paragraph begins, or nobody knows who is speaking", () => {
    const book = readBook(
      "own",
      "",
      "- C'era una volta...\n- Un re! - diranno subito i miei lettori.\n- No.\n- E poi?",
    );
    const { lines, next } = pageOf(book, START, 600);
    expect(lines).toEqual([
      "- C'era una volta...",
      "- Un re! - diranno subito i miei lettori.",
      "- No.",
      "- E poi?",
    ]);
    expect(progressOf(book, next).share).toBe(1);
  });

  it("say how many pages are left, down to the last one of the chapter", async () => {
    for (const letters of [300, 640, 900]) {
      let mark = START;
      for (let last = Number.POSITIVE_INFINITY; ;) {
        const book = await loadBook("it/pinocchio", mark);
        const { chapter, left } = progressOf(book, mark);
        if (chapter > 0) {
          expect(last).toBeLessThanOrEqual(2);
          break;
        }
        // Sentences are not all as long as the page wants them: a page more or less.
        const pages = pagesIn(left, letters);
        expect(pages).toBeLessThanOrEqual(last + 1);
        last = pages;
        mark = pageOf(book, mark, letters).next;
      }
    }
  });

  it("remember the last words, but not those of another chapter", async () => {
    const mark = { paragraph: 6, character: 0 };
    const { before } = progressOf(await loadBook("it/pinocchio", mark), mark);
    expect(before).toMatch(/^\S.* come una ciliegia matura\.$/u);
    expect(before.length).toBeLessThanOrEqual(60);
    const second = await loadBook("it/pinocchio", { paragraph: 26, character: 0 });
    expect(progressOf(second, { paragraph: 26, character: 0 })).toMatchObject({
      chapter: 1,
      before: "",
    });
  });

  it("do not end a page before what somebody is about to say", () => {
    const book = readBook(
      "own",
      "",
      `${"Il gatto dorme sul tetto. ".repeat(5).trim()}\nPoi si svegliò e disse:\n- Ho fame! - E scese in cucina.\n${"Il gatto mangia. ".repeat(9).trim()}`,
    );
    const { lines } = pageOf(book, START, 150);
    expect(lines.join(" ")).toMatch(/disse: - Ho fame!/u);
  });

  it("start from the latest page of the same book", () => {
    const runs = [
      runOf("it/pinocchio", { paragraph: 3, character: 0 }, ["uno due"], 2),
      runOf("it/pinocchio", START, ["uno"], 1),
      runOf("it/tigri", { paragraph: 9, character: 0 }, ["uno"], 3),
    ];
    expect(bookmarkOf("it/pinocchio", runs)).toEqual({ paragraph: 3, character: 8 });
    expect(bookmarkOf("en/alice", runs)).toEqual(START);
    const own = { ...runOf("", START, ["uno due"], 4), place: "text:0a-1b.2.5" };
    expect(bookmarkOf("text:0a-1b", [...runs, own])).toEqual({ paragraph: 2, character: 13 });
  });
});

describe("own texts", () => {
  it("take the characters of the keyboard, and tell the ones that it lacks", () => {
    const text = "«È vero…» disse l’uomo – e “basta”.\u00A0Café\u200B 🎉 a 5 €.";
    const book = readBook("own", "", text);
    const page = pageOf(book, START, 40, layout);
    expect(page.lines.join(" ")).toBe('"E vero..." disse l\'uomo - e "basta". Cafe a 5 ?.');
    expect(page.odd).toBe("€");
    expect(bookmarkOf("own", [])).toEqual(START);
  });

  it("join the lines of a file folded at a fixed width", () => {
    const text =
      "First line of a\r\nparagraph.\r\n\r\n# Two\r\n\r\nSecond\nparagraph.\n\n\nThird.\n";
    const book = readBook("own", "", text);
    expect(book.chapters.map(({ title, paragraphs }) => ({ title, paragraphs }))).toEqual([
      { title: "", paragraphs: ["First line of a paragraph."] },
      { title: "Two", paragraphs: ["Second paragraph.", "Third."] },
    ]);
    expect(readBook("own", "", "One\nTwo").chapters[0]?.paragraphs).toEqual(["One", "Two"]);
  });

  it("do not end a page after a title", () => {
    const book = readBook(
      "own",
      "",
      "It was Mr. Holmes. He looked at J. Watson, then he sat down.",
    );
    const { lines, next } = pageOf(book, START, 53);
    expect(lines.join(" ")).toContain("sat down.");
    expect(progressOf(book, next).share).toBe(1);
  });

  it("are cut between words where no sentence ends, and lose nothing", () => {
    for (const text of [
      "una riga senza punti ".repeat(300).trim(),
      "ciao. tutto bene. ".repeat(300).trim(),
    ]) {
      const book = readBook("own", "", text);
      const pages: string[] = [];
      for (let mark = START; ;) {
        const { lines, next } = pageOf(book, mark, 200);
        if (lines.length === 0) break;
        pages.push(lines.join(" "));
        mark = next;
      }
      expect(pages.join(" ")).toBe(text);
      expect(Math.max(...pages.map(({ length }) => length))).toBeLessThanOrEqual(1200);
    }
  });

  it("survive a word longer than a line, and an empty text", () => {
    const word = "x".repeat(90);
    const { lines } = pageOf(readBook("own", "", `See ${word} for more.`), START, 60);
    expect(lines.join(" ")).toBe(`See ${word} for more.`);
    expect(pageOf(readBook("own", "", " \n "), START, 60).lines).toEqual([]);
  });
});
