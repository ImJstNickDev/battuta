import { describe, expect, it } from "vitest";
import { inPercent } from "../../app/numbers";
import type { Book, Progress } from "../../learn/books";
import { overwriteGetLocale } from "../../paraglide/runtime";
import { chapterName, chaptersOf, pagesFrom } from "./book";

overwriteGetLocale(() => "it");

const book = (count: number, title = "Capitolo # - T"): Book => ({
  id: "it/x",
  title: "",
  author: "",
  chapters: Array.from({ length: count }, (_, index) => ({
    title: title.replace("#", String(index + 1)),
    paragraphs: [],
    count: 0,
    letters: 0,
  })),
});
const at = (chapter: number, more: Partial<Progress> = {}): Progress => ({
  share: 0,
  chapter,
  left: 3000,
  before: "",
  ...more,
});

describe("the chapters of a book", () => {
  it("shows a few of them around the open one, and how many are left", () => {
    const { items, here, prize } = chaptersOf(book(36), at(12), 600, "book:it.x.0.0");
    expect(items[here]).toMatchObject({ name: "Capitolo 13", task: "T", place: "book:it.x.0.0" });
    expect(items.filter(({ place }) => place)).toHaveLength(1);
    expect(items.at(-1)?.name).toBe("Capitolo 18");
    expect(prize.name).toBe("ancora 18 capitoli");
    expect(chaptersOf(book(4), at(3), 600, "book:it.x.0.0").prize.name).toBe("Fine del libro");
  });

  it("says how much is left of the open one, and the words after which it goes on", () => {
    const now = at(0, { before: "una ciliegia matura." });
    const { items } = chaptersOf(book(4), now, 600, "book:it.x.0.120");
    expect(items[0]?.time).toBe("ancora 5 pagine");
    expect(items[0]?.begun).toBe(false);
    expect(items[0]?.task).toContain("una ciliegia matura.");
  });
});

it("names a chapter without a title, and shortens one that tells the whole story", () => {
  expect(chapterName(book(3, ""), 1)).toBe("Parte 2");
  expect(chapterName(book(1, "Come andò che Maestro Ciliegia trovò un pezzo di legno"), 0)).toBe(
    "Come andò che Maestro Ciliegia…",
  );
});

it("says how many pages are left, with the chapter if there are several", () => {
  expect(pagesFrom(book(2), at(1, { left: 700 }), 600)).toBe("Capitolo 2, ancora una pagina");
  expect(pagesFrom(book(1), at(0), 600)).toBe("Ancora 5 pagine");
});

it("moves at every page of a long book, and says that it is over only at the end", () => {
  expect(inPercent(0.0126)).toBe("1,2%");
  expect(inPercent(0.9999)).toBe("99,9%");
  expect(inPercent(0.0002)).toBe("0,1%");
});
