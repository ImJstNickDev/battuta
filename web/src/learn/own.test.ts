import { describe, expect, it } from "vitest";
import type { Event } from "../model";
import { readBook } from "./books";
import { firstOf, readFile, TextError, textsIn, type Trouble } from "./own";
import { readZip } from "./zip";
import { zipOf } from "./zip-fixture";

const bytes = (text: string) => new TextEncoder().encode(text);
const file = (content: BlobPart, name = "Il mio_diario.txt") => new File([content], name);

const trouble = async (one: File): Promise<Trouble | undefined> => {
  try {
    await readFile(one);
  } catch (error) {
    return error instanceof TextError ? error.trouble : undefined;
  }
  return undefined;
};

const fact = (id: string) => ({ id, at: 0, day: "2026-12-25" });

it("shows names that cannot turn a page around, nor climb over it", () => {
  const data = {
    id: "a",
    title: `\u202eoiraiD\u200b\u0000 q${"\u0301".repeat(40)}`,
    author: "\u2067",
  };
  const [text] = textsIn([{ ...fact("a"), kind: "text", data }]);
  expect(text).toEqual({ id: "a", title: "oiraiD q\u0301\u0301", author: "" });
});

it("knows the texts of a person by their last names, the latest first", () => {
  const named = (id: string, text: string, title: string): Event => ({
    ...fact(id),
    kind: "text",
    data: { id: text, title, author: "" },
  });
  const events: Event[] = [
    named("a", "a", "Lettere"),
    named("b", "b", "Senza nome"),
    named("c", "c", "Ricette"),
    named("late", "a", "Lettere alla nonna"),
    { ...fact("d"), kind: "drop", data: { id: "c" } },
    // Its text went away with a reset.
    named("alone", "z", "Un nome solo"),
  ];
  expect(textsIn(events).map(({ title }) => title)).toEqual(["Senza nome", "Lettere alla nonna"]);
});

it("names a text by its first line, without cutting a word", () => {
  expect(firstOf("\n# Lezione di storia\n\nNel 1492")).toBe("Lezione di storia");
  const long = "Quel ramo del lago di Como, che volge a mezzogiorno, tra due catene non interrotte";
  expect(firstOf(long)).toBe("Quel ramo del lago di Como, che volge a mezzogiorno, tra due…");
  expect(firstOf("a".repeat(90))).toBe(`${"a".repeat(59)}…`);
});

describe("plain files", () => {
  it("takes the name of the file for a title", async () => {
    expect(await readFile(file("Ciao.\nCome va?"))).toEqual({
      title: "Il mio diario",
      author: "",
      text: "Ciao.\nCome va?",
    });
  });

  it("reads what old computers wrote", async () => {
    const latin = Uint8Array.of(0x70, 0x65, 0x72, 0x63, 0x68, 0xe9, 0x20, 0x93, 0x73, 0xec, 0x94);
    expect((await readFile(file(latin))).text).toBe("perché “sì”");
    const wide = Uint8Array.of(0xff, 0xfe, 0xe8, 0x00, 0x21, 0x00);
    expect((await readFile(file(wide))).text).toBe("è!");
  });

  it("leaves the licence out of the books of Project Gutenberg", async () => {
    const book = [
      "The Project Gutenberg eBook of Emma",
      "Title: Emma",
      "Author: Jane Austen",
      "*** START OF THE PROJECT GUTENBERG EBOOK EMMA ***",
      "",
      "Emma Woodhouse, handsome, clever, and rich.",
      "*** END OF THE PROJECT GUTENBERG EBOOK EMMA ***",
      "Most people start at our website.",
    ].join("\r\n");
    expect(await readFile(file(book))).toEqual({
      title: "Emma",
      author: "Jane Austen",
      text: "Emma Woodhouse, handsome, clever, and rich.",
    });
  });

  it("finds the chapters by their numbers", async () => {
    const { text } = await readFile(
      file(
        "CHAPTER I.  Down\nCHAPTER II.  Pool\n\nChapter I\n\nAlice 1\n\nChapter 2: Pool\n\nTears.",
      ),
    );
    const { chapters } = readBook("text:a", "", text);
    expect(chapters.map(({ title, paragraphs }) => [title, paragraphs])).toEqual([
      ["Chapter I", ["Alice 1"]],
      ["Chapter 2: Pool", ["Tears."]],
    ]);
    // One number says nothing, and a list is no book.
    for (const plain of ["Chapter 1\n\nAlice.", "1. Milk\n2. Bread"])
      expect((await readFile(file(plain))).text).toBe(plain);
  });

  it("says what is wrong with a file", async () => {
    expect(await trouble(file(" \n\n"))).toBe("empty");
    expect(await trouble(file("# Only a title\n"))).toBe("empty");
    expect(await trouble(file(Uint8Array.of(0x89, 0x50, 0, 0, 1)))).toBe("unknown");
    expect(await trouble(file("%PDF-1.7 words"))).toBe("unknown");
    expect(await trouble(file(new Uint8Array(21 << 20)))).toBe("large");
    // A document of a word processor is an archive too.
    expect(await trouble(file(await zipOf({ "word/document.xml": "<w/>" })))).toBe("unknown");
    expect(await trouble(file(bytes("PK and nothing more"), "book.epub"))).toBe("broken");
  });
});

describe("archives", () => {
  it("opens what was packed and what was not", async () => {
    const long = "acqua ".repeat(5000);
    const zip = readZip(await zipOf({ mimetype: "stored", "perché/one.txt": long }, ["mimetype"]));
    expect(new TextDecoder().decode(await zip.open("mimetype"))).toBe("stored");
    expect(new TextDecoder().decode(await zip.open("perché/one.txt"))).toBe(long);
    expect(zip.has("two.txt")).toBe(false);
    await expect(zip.open("two.txt")).rejects.toThrow("two.txt");
  });

  it("does not open a small file that hides a huge one", async () => {
    const zip = readZip(await zipOf({ bomb: "0".repeat(33 << 20) }));
    await expect(zip.open("bomb")).rejects.toThrow("large");
    // Nor many that are huge only together.
    const half = "0".repeat(17 << 20);
    const two = readZip(await zipOf({ one: half, two: half }, ["two"]));
    await two.open("one");
    await expect(two.open("two")).rejects.toThrow("large");
  });

  it("refuses an archive that was cut", async () => {
    const whole = await zipOf({ one: "1", two: "2" });
    expect(() => readZip(whole.subarray(0, whole.length - 10))).toThrow("archive");
  });
});
